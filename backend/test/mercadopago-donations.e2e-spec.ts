import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { resetDb } from './helpers/reset-db';
import {
  signMercadoPagoReturn,
  signMercadoPagoWebhook,
} from '../src/modules/payments/mercadopago-signature';

const secret = 'e2e-mercadopago-webhook-secret';
const accessToken = 'TEST-e2e-1234567890abcdef';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('Mercado Pago Parte 1 (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let token: string;
  let orgId: string;
  let tempDir: string;
  let envFile: string;
  let paymentsById: Map<string, Record<string, unknown>>;
  let preferenceCounter = 0;

  const previousFetch = global.fetch;
  const savedEnv = {
    envFile: process.env.MERCADOPAGO_ENV_FILE,
    enabled: process.env.PAYMENTS_ENABLED,
    appUrl: process.env.APP_PUBLIC_URL,
    apiUrl: process.env.PAYMENTS_API_PUBLIC_URL,
    webhookUrl: process.env.MERCADOPAGO_WEBHOOK_URL,
  };

  const webhookHeaders = (dataId: string) => {
    const ts = Math.floor(Date.now() / 1000).toString();
    const requestId = `req-${dataId}`;
    const v1 = signMercadoPagoWebhook({
      secret,
      dataId,
      requestId,
      ts,
    });
    return { requestId, ts, v1 };
  };

  const postWebhook = (dataId: string, type = 'payment') => {
    const headers = webhookHeaders(dataId);
    return request(app.getHttpServer())
      .post('/donations/mercadopago/webhook')
      .set('Content-Type', 'application/json')
      .set('x-signature', `ts=${headers.ts},v1=${headers.v1}`)
      .set('x-request-id', headers.requestId)
      .send({ type, action: 'payment.created', data: { id: dataId } });
  };

  const expectSummary = async (count: number, total: number) => {
    const res = await request(app.getHttpServer())
      .get('/organizations/me/summary')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body.donationsCount).toBe(count);
    expect(Number(res.body.totalAmount)).toBe(total);
  };

  beforeAll(async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'impacta-mp-e2e-'));
    envFile = path.join(tempDir, 'mercadopago.env');
    writeFileSync(
      envFile,
      [
        'MERCADOPAGO_ENV=sandbox',
        `MERCADOPAGO_ACCESS_TOKEN=${accessToken}`,
        `MERCADOPAGO_WEBHOOK_SECRET=${secret}`,
      ].join('\n'),
      { mode: 0o600 },
    );
    chmodSync(envFile, 0o600);

    process.env.MERCADOPAGO_ENV_FILE = envFile;
    process.env.PAYMENTS_ENABLED = 'true';
    process.env.APP_PUBLIC_URL = 'https://impacta.test';
    delete process.env.PAYMENTS_API_PUBLIC_URL;
    delete process.env.MERCADOPAGO_WEBHOOK_URL;

    paymentsById = new Map();
    global.fetch = jest.fn((input: any, init?: any) => {
      const url = String(input);
      if (url === 'https://api.mercadopago.com/users/me') {
        return Promise.resolve(
          jsonResponse({ id: 1, tags: ['normal', 'test_user'] }),
        );
      }
      if (url === 'https://api.mercadopago.com/checkout/preferences') {
        preferenceCounter += 1;
        return Promise.resolve(
          jsonResponse({
            id: `pref-${preferenceCounter}`,
            init_point: `https://www.mercadopago.cl/checkout/v1/redirect?pref=${preferenceCounter}`,
            sandbox_init_point: `https://sandbox.mercadopago.com/checkout/v1/redirect?pref=${preferenceCounter}`,
          }),
        );
      }
      const paymentMatch = /\/v1\/payments\/(\d+)$/.exec(url);
      if (paymentMatch) {
        const payment = paymentsById.get(paymentMatch[1]);
        if (!payment) return Promise.resolve(jsonResponse({}, 404));
        return Promise.resolve(jsonResponse(payment));
      }
      throw new Error(`Unexpected fetch in e2e: ${url} ${init?.method}`);
    }) as any;

    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication({ rawBody: true });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    db = mod.get(DatabaseService);
    await resetDb(db);

    const passwordHash = await bcrypt.hash('pw123456', 10);
    const org = await db.organization.create({
      data: {
        name: 'ONG Impacta',
        slug: 'impacta',
        plan: 'FREE',
        config: { paymentsEnabled: true },
        users: {
          create: { email: 'admin@impacta.cl', passwordHash, role: 'ADMIN' },
        },
      },
    });
    orgId = org.id;

    token = (
      await request(app.getHttpServer()).post('/auth/login').send({
        email: 'admin@impacta.cl',
        password: 'pw123456',
        orgSlug: 'impacta',
      })
    ).body.access_token;
  });

  afterAll(async () => {
    await app.close();
    rmSync(tempDir, { recursive: true, force: true });
    global.fetch = previousFetch;
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    restore('MERCADOPAGO_ENV_FILE', savedEnv.envFile);
    restore('PAYMENTS_ENABLED', savedEnv.enabled);
    restore('APP_PUBLIC_URL', savedEnv.appUrl);
    restore('PAYMENTS_API_PUBLIC_URL', savedEnv.apiUrl);
    restore('MERCADOPAGO_WEBHOOK_URL', savedEnv.webhookUrl);
  });

  it('crea donación PENDING y preferencia CLP entera con external_reference = id local', async () => {
    const res = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 15000, currency: 'CLP' })
      .expect(201);

    expect(res.body.status).toBe('PENDING');
    expect(res.body.gatewayRef).toMatch(/^local_/);
    expect(res.body.paymentUrl).toMatch(
      /^https:\/\/www\.mercadopago\.cl\/checkout\/v1\/redirect/,
    );
    await expectSummary(0, 0);

    const fetchMock = global.fetch as unknown as jest.Mock;
    const preferenceCall = fetchMock.mock.calls.find(
      ([url]) =>
        String(url) === 'https://api.mercadopago.com/checkout/preferences',
    );
    expect(preferenceCall).toBeDefined();
    const body = JSON.parse(preferenceCall![1].body);
    expect(body.items).toEqual([
      {
        title: 'Donación a ONG Impacta',
        quantity: 1,
        currency_id: 'CLP',
        unit_price: 15000,
      },
    ]);
    expect(body.external_reference).toBe(res.body.id);
    expect(body.notification_url).toBe(
      'https://impacta.test/api/donations/mercadopago/webhook',
    );
    expect(body.back_urls.pending).toContain(
      `/api/donations/mercadopago/return/${res.body.id}/`,
    );
  });

  it('aprobado confirma la donación y actualiza contadores una sola vez aunque el aviso se repita', async () => {
    const donor = await db.member.create({
      data: {
        organizationId: orgId,
        firstName: 'Ana',
        lastName: 'Perez',
        email: 'ana@example.com',
        rut: '1-9',
      },
    });
    const campaign = await db.campaign.create({
      data: {
        organizationId: orgId,
        name: 'Bosque nativo',
        goalAmount: 100000,
      },
    });
    const page = await db.campaignP2PPage.create({
      data: {
        organizationId: orgId,
        campaignId: campaign.id,
        memberId: donor.id,
        slug: 'reto-ana',
        title: 'Reto de Ana',
        personalGoal: 50000,
      },
    });

    const paymentsStatus = await request(app.getHttpServer())
      .get(`/p2p/${page.slug}/payments`)
      .expect(200);
    expect(paymentsStatus.body).toEqual({ enabled: true });

    const created = await request(app.getHttpServer())
      .post(`/p2p/${page.slug}/donations`)
      .send({ amount: 15000, payerEmail: 'donante@example.com' })
      .expect(201);
    expect(created.body).toEqual({
      paymentUrl: expect.stringContaining('www.mercadopago.cl'),
    });
    expect(Object.keys(created.body)).toEqual(['paymentUrl']);

    const storedDonation = await db.donation.findFirstOrThrow({
      where: {
        organizationId: orgId,
        p2pPageId: page.id,
        status: 'PENDING',
      },
      orderBy: { createdAt: 'desc' },
    });
    const donationId = storedDonation.id;

    paymentsById.set('111111', {
      id: 111111,
      status: 'approved',
      external_reference: donationId,
      transaction_amount: 15000,
      currency_id: 'CLP',
    });

    const first = await postWebhook('111111').expect(200);
    expect(first.body).toMatchObject({
      received: true,
      status: 'SUCCEEDED',
      applied: true,
    });
    await expectSummary(1, 15000);

    const updatedPage = await db.campaignP2PPage.findUniqueOrThrow({
      where: { id: page.id },
    });
    const updatedCampaign = await db.campaign.findUniqueOrThrow({
      where: { id: campaign.id },
    });
    expect(Number(updatedPage.currentAmount)).toBe(15000);
    expect(Number(updatedCampaign.currentAmount)).toBe(15000);

    const replay = await postWebhook('111111').expect(200);
    expect(replay.body).toMatchObject({ status: 'SUCCEEDED', duplicate: true });
    await expectSummary(1, 15000);
    const afterReplay = await db.donation.findUniqueOrThrow({
      where: { id: donationId },
    });
    expect(afterReplay.status).toBe('SUCCEEDED');
    expect(afterReplay.captureId).toBe('111111');
    const pageAfterReplay = await db.campaignP2PPage.findUniqueOrThrow({
      where: { id: page.id },
    });
    expect(Number(pageAfterReplay.currentAmount)).toBe(15000);
    expect(Number(afterReplay.amount)).toBe(15000);
  });

  it('rechaza aviso con firma inválida sin marcar pagado', async () => {
    const created = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 8000, currency: 'CLP' })
      .expect(201);
    paymentsById.set('222222', {
      id: 222222,
      status: 'approved',
      external_reference: created.body.id,
      transaction_amount: 8000,
      currency_id: 'CLP',
    });

    await request(app.getHttpServer())
      .post('/donations/mercadopago/webhook')
      .set('Content-Type', 'application/json')
      .set('x-signature', `ts=1700000000,v1=${'f'.repeat(64)}`)
      .set('x-request-id', 'req-bad')
      .send({ type: 'payment', data: { id: '222222' } })
      .expect(401);

    const stored = await db.donation.findUniqueOrThrow({
      where: { id: created.body.id },
    });
    expect(stored.status).toBe('PENDING');
    await expectSummary(1, 15000);
  });

  it('monto, moneda o referencia que no coinciden no marcan pagado', async () => {
    const created = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 12000, currency: 'CLP' })
      .expect(201);

    paymentsById.set('333333', {
      id: 333333,
      status: 'approved',
      external_reference: created.body.id,
      transaction_amount: 11999,
      currency_id: 'CLP',
    });
    await postWebhook('333333').expect(422);

    paymentsById.set('444444', {
      id: 444444,
      status: 'approved',
      external_reference: created.body.id,
      transaction_amount: 12000,
      currency_id: 'USD',
    });
    await postWebhook('444444').expect(422);

    paymentsById.set('555555', {
      id: 555555,
      status: 'approved',
      external_reference: 'donation-ajena',
      transaction_amount: 12000,
      currency_id: 'CLP',
    });
    await postWebhook('555555').expect(422);

    const stored = await db.donation.findUniqueOrThrow({
      where: { id: created.body.id },
    });
    expect(stored.status).toBe('PENDING');
    await expectSummary(1, 15000);
  });

  it('rechazado queda FAILED sin sumar y permite reintentar con una donación nueva', async () => {
    const first = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 8000, currency: 'CLP' })
      .expect(201);
    paymentsById.set('666666', {
      id: 666666,
      status: 'rejected',
      external_reference: first.body.id,
      transaction_amount: 8000,
      currency_id: 'CLP',
    });
    const rejected = await postWebhook('666666').expect(200);
    expect(rejected.body).toMatchObject({ status: 'FAILED', applied: true });
    await expectSummary(1, 15000);

    const failed = await db.donation.findUniqueOrThrow({
      where: { id: first.body.id },
    });
    expect(failed.status).toBe('FAILED');
    expect(failed.captureId).toBe('666666');

    const retry = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 8000, currency: 'CLP' })
      .expect(201);
    expect(retry.body.id).not.toBe(first.body.id);
    expect(retry.body.status).toBe('PENDING');
    expect(retry.body.gatewayRef).not.toBe(first.body.gatewayRef);
    expect(retry.body.paymentUrl).toContain('www.mercadopago.cl');
    await expectSummary(1, 15000);
  });

  it('retorno firmado consulta GET payment, marca pagado y status público devuelve SUCCEEDED', async () => {
    const created = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 5000, currency: 'CLP' })
      .expect(201);
    paymentsById.set('777777', {
      id: 777777,
      status: 'approved',
      external_reference: created.body.id,
      transaction_amount: 5000,
      currency_id: 'CLP',
    });
    const signature = signMercadoPagoReturn(secret, created.body.id);

    const returnRes = await request(app.getHttpServer())
      .get(
        `/donations/mercadopago/return/${created.body.id}/${signature}?payment_id=777777`,
      )
      .expect(302);
    expect(returnRes.headers.location).toBe(
      `https://impacta.test/pago/resultado/${created.body.id}/${signature}`,
    );

    const statusRes = await request(app.getHttpServer())
      .get(`/donations/mercadopago/status/${created.body.id}/${signature}`)
      .expect(200);
    expect(statusRes.body).toEqual({
      id: created.body.id,
      status: 'SUCCEEDED',
    });
    await expectSummary(2, 20000);

    await request(app.getHttpServer())
      .get(`/donations/mercadopago/status/${created.body.id}/${'f'.repeat(64)}`)
      .expect(401);
  });

  it('ruta pública devuelve solo paymentUrl y con pagos apagados responde 503 sin crear nada', async () => {
    const donor = await db.member.create({
      data: {
        organizationId: orgId,
        firstName: 'Belen',
        lastName: 'Soto',
        email: 'belen@example.com',
        rut: '2-7',
      },
    });
    const campaign = await db.campaign.create({
      data: {
        organizationId: orgId,
        name: 'Campaña pública',
        goalAmount: 50000,
      },
    });
    const page = await db.campaignP2PPage.create({
      data: {
        organizationId: orgId,
        campaignId: campaign.id,
        memberId: donor.id,
        slug: 'reto-publico',
        title: 'Reto público',
        personalGoal: 50000,
      },
    });

    const before = await db.donation.count();
    const enabledRes = await request(app.getHttpServer())
      .post(`/p2p/${page.slug}/donations`)
      .send({ amount: 4000 })
      .expect(201);
    expect(enabledRes.body).toEqual({
      paymentUrl: expect.stringContaining('www.mercadopago.cl'),
    });
    expect(Object.keys(enabledRes.body)).toEqual(['paymentUrl']);
    expect(await db.donation.count()).toBe(before + 1);

    const previousEnabled = process.env.PAYMENTS_ENABLED;
    process.env.PAYMENTS_ENABLED = 'false';
    try {
      const beforeOff = await db.donation.count();
      const offRes = await request(app.getHttpServer())
        .post(`/p2p/${page.slug}/donations`)
        .send({ amount: 4000 })
        .expect(503);
      expect(offRes.body).toMatchObject({ error: 'PAYMENTS_UNAVAILABLE' });
      expect(await db.donation.count()).toBe(beforeOff);
    } finally {
      if (previousEnabled === undefined) delete process.env.PAYMENTS_ENABLED;
      else process.env.PAYMENTS_ENABLED = previousEnabled;
    }
  });

  it('rejected y luego approved con otro pago pasa a SUCCEEDED una sola vez; avisos repetidos e inverso no bajan el estado', async () => {
    const donor = await db.member.create({
      data: {
        organizationId: orgId,
        firstName: 'Carla',
        lastName: 'Rojas',
        email: 'carla@example.com',
        rut: '3-5',
      },
    });
    const campaign = await db.campaign.create({
      data: {
        organizationId: orgId,
        name: 'Campaña transiciones',
        goalAmount: 100000,
      },
    });
    const page = await db.campaignP2PPage.create({
      data: {
        organizationId: orgId,
        campaignId: campaign.id,
        memberId: donor.id,
        slug: 'reto-transiciones',
        title: 'Reto transiciones',
        personalGoal: 50000,
      },
    });

    const baselineSummary = (
      await request(app.getHttpServer())
        .get('/organizations/me/summary')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body;

    const first = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 7000,
        currency: 'CLP',
        campaignId: campaign.id,
        p2pPageId: page.id,
      })
      .expect(201);

    paymentsById.set('888888', {
      id: 888888,
      status: 'rejected',
      external_reference: first.body.id,
      transaction_amount: 7000,
      currency_id: 'CLP',
    });
    const rejected = await postWebhook('888888').expect(200);
    expect(rejected.body).toMatchObject({
      status: 'FAILED',
      applied: true,
    });
    const afterRejectedSummary = (
      await request(app.getHttpServer())
        .get('/organizations/me/summary')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body;
    expect(afterRejectedSummary.donationsCount).toBe(
      baselineSummary.donationsCount,
    );
    expect(Number(afterRejectedSummary.totalAmount)).toBe(
      Number(baselineSummary.totalAmount),
    );
    expect(
      Number(
        (await db.campaignP2PPage.findUniqueOrThrow({ where: { id: page.id } }))
          .currentAmount,
      ),
    ).toBe(0);

    paymentsById.set('888889', {
      id: 888889,
      status: 'approved',
      external_reference: first.body.id,
      transaction_amount: 7000,
      currency_id: 'CLP',
    });
    const approvedAfterRejected = await postWebhook('888889').expect(200);
    expect(approvedAfterRejected.body).toMatchObject({
      status: 'SUCCEEDED',
      applied: true,
    });

    const afterApprovedSummary = (
      await request(app.getHttpServer())
        .get('/organizations/me/summary')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body;
    expect(afterApprovedSummary.donationsCount).toBe(
      baselineSummary.donationsCount + 1,
    );
    expect(Number(afterApprovedSummary.totalAmount)).toBe(
      Number(baselineSummary.totalAmount) + 7000,
    );
    expect(
      Number(
        (await db.campaignP2PPage.findUniqueOrThrow({ where: { id: page.id } }))
          .currentAmount,
      ),
    ).toBe(7000);
    expect(
      Number(
        (await db.campaign.findUniqueOrThrow({ where: { id: campaign.id } }))
          .currentAmount,
      ),
    ).toBe(7000);
    const storedFirst = await db.donation.findUniqueOrThrow({
      where: { id: first.body.id },
    });
    expect(storedFirst.status).toBe('SUCCEEDED');
    expect(storedFirst.captureId).toBe('888889');

    const repeatedRejected = await postWebhook('888888').expect(200);
    expect(repeatedRejected.body).toMatchObject({
      status: 'SUCCEEDED',
      applied: false,
    });
    const repeatedApproved = await postWebhook('888889').expect(200);
    expect(repeatedApproved.body).toMatchObject({
      status: 'SUCCEEDED',
      duplicate: true,
    });
    const afterRepeatsSummary = (
      await request(app.getHttpServer())
        .get('/organizations/me/summary')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body;
    expect(afterRepeatsSummary.donationsCount).toBe(
      baselineSummary.donationsCount + 1,
    );
    expect(Number(afterRepeatsSummary.totalAmount)).toBe(
      Number(baselineSummary.totalAmount) + 7000,
    );
    expect(
      Number(
        (await db.campaignP2PPage.findUniqueOrThrow({ where: { id: page.id } }))
          .currentAmount,
      ),
    ).toBe(7000);

    // Orden inverso: approved primero y rejected después nunca baja SUCCEEDED.
    const second = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 3000,
        currency: 'CLP',
        campaignId: campaign.id,
        p2pPageId: page.id,
      })
      .expect(201);
    paymentsById.set('888890', {
      id: 888890,
      status: 'approved',
      external_reference: second.body.id,
      transaction_amount: 3000,
      currency_id: 'CLP',
    });
    const approvedFirst = await postWebhook('888890').expect(200);
    expect(approvedFirst.body).toMatchObject({
      status: 'SUCCEEDED',
      applied: true,
    });

    paymentsById.set('888891', {
      id: 888891,
      status: 'rejected',
      external_reference: second.body.id,
      transaction_amount: 3000,
      currency_id: 'CLP',
    });
    const rejectedLater = await postWebhook('888891').expect(200);
    expect(rejectedLater.body).toMatchObject({
      status: 'SUCCEEDED',
      applied: false,
    });
    const storedSecond = await db.donation.findUniqueOrThrow({
      where: { id: second.body.id },
    });
    expect(storedSecond.status).toBe('SUCCEEDED');
    expect(storedSecond.captureId).toBe('888890');
    const finalSummary = (
      await request(app.getHttpServer())
        .get('/organizations/me/summary')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body;
    expect(finalSummary.donationsCount).toBe(
      baselineSummary.donationsCount + 2,
    );
    expect(Number(finalSummary.totalAmount)).toBe(
      Number(baselineSummary.totalAmount) + 10000,
    );
    expect(
      Number(
        (await db.campaignP2PPage.findUniqueOrThrow({ where: { id: page.id } }))
          .currentAmount,
      ),
    ).toBe(10000);
  });
});
