import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { resetDb } from './helpers/reset-db';
import { signDonationsWebhook } from '../src/modules/donations/webhook-signature';

describe('Security critical 2: webhook, demo-requests, species y P2P (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let orgAId: string;
  let orgBId: string;
  let tokenA: string;
  let tokenB: string;
  let memberAId: string;
  let memberBId: string;
  let campaignAId: string;
  let campaignBId: string;
  let speciesAId: string;
  let speciesBId: string;

  const previousSecret = process.env.DONATIONS_WEBHOOK_SECRET;
  const previousDemoSlug = process.env.DEMO_REQUESTS_ORGANIZATION_SLUG;
  const webhookSecret = 'e2e-critical2-webhook-secret';

  const login = async (email: string, orgSlug: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'pw123456', orgSlug })
      .expect(200);
    return res.body.access_token as string;
  };

  const signCallback = (params: {
    payload: Record<string, unknown>;
    eventId?: string;
    timestamp?: number;
    secret?: string;
  }) => {
    const timestamp = String(params.timestamp ?? Math.floor(Date.now() / 1000));
    const eventId =
      params.eventId ??
      `evt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const rawBody = JSON.stringify(params.payload);
    const signature = signDonationsWebhook(
      params.secret ?? webhookSecret,
      timestamp,
      eventId,
      Buffer.from(rawBody, 'utf8'),
    );
    return {
      rawBody,
      eventId,
      timestamp,
      signature,
      send: () =>
        request(app.getHttpServer())
          .post('/donations/callback')
          .set('Content-Type', 'application/json')
          .set('x-webhook-signature', `sha256=${signature}`)
          .set('x-webhook-timestamp', timestamp)
          .set('x-webhook-event-id', eventId)
          .send(rawBody),
    };
  };

  beforeAll(async () => {
    process.env.DONATIONS_WEBHOOK_SECRET = webhookSecret;
    process.env.DEMO_REQUESTS_ORGANIZATION_SLUG = 'impacta';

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
    const orgA = await db.organization.create({
      data: {
        name: 'Org A',
        slug: 'impacta',
        plan: 'FREE',
        users: {
          create: { email: 'admin@a.cl', passwordHash, role: 'ADMIN' },
        },
      },
    });
    orgAId = orgA.id;
    const orgB = await db.organization.create({
      data: {
        name: 'Org B',
        slug: 'org-b',
        plan: 'FREE',
        users: {
          create: { email: 'admin@b.cl', passwordHash, role: 'ADMIN' },
        },
      },
    });
    orgBId = orgB.id;

    tokenA = await login('admin@a.cl', 'impacta');
    tokenB = await login('admin@b.cl', 'org-b');

    const memberA = await db.member.create({
      data: {
        organizationId: orgAId,
        firstName: 'Ana',
        lastName: 'Socia',
        email: 'ana@a.cl',
        rut: '11.111.111-1',
        status: 'ACTIVE',
      },
    });
    memberAId = memberA.id;
    const memberB = await db.member.create({
      data: {
        organizationId: orgBId,
        firstName: 'Bruno',
        lastName: 'Socio',
        email: 'bruno@b.cl',
        rut: '22.222.222-2',
        status: 'ACTIVE',
      },
    });
    memberBId = memberB.id;

    const campaignA = await db.campaign.create({
      data: {
        organizationId: orgAId,
        name: 'Campaña A',
        goalAmount: 100000,
      },
    });
    campaignAId = campaignA.id;
    const campaignB = await db.campaign.create({
      data: {
        organizationId: orgBId,
        name: 'Campaña B',
        goalAmount: 100000,
      },
    });
    campaignBId = campaignB.id;

    const speciesA = await db.species.create({
      data: { organizationId: orgAId, commonName: 'Especie A' },
    });
    speciesAId = speciesA.id;
    const speciesB = await db.species.create({
      data: { organizationId: orgBId, commonName: 'Especie B' },
    });
    speciesBId = speciesB.id;
  });

  afterAll(async () => {
    await app.close();
    if (previousSecret === undefined) {
      delete process.env.DONATIONS_WEBHOOK_SECRET;
    } else {
      process.env.DONATIONS_WEBHOOK_SECRET = previousSecret;
    }
    if (previousDemoSlug === undefined) {
      delete process.env.DEMO_REQUESTS_ORGANIZATION_SLUG;
    } else {
      process.env.DEMO_REQUESTS_ORGANIZATION_SLUG = previousDemoSlug;
    }
  });

  const createDonation = async (
    token: string,
    extra: Record<string, unknown> = {},
  ) => {
    const res = await request(app.getHttpServer())
      .post('/donations')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 10000, ...extra })
      .expect(201);
    return res.body as { id: string; gatewayRef: string };
  };

  describe('POST /donations/callback', () => {
    it('rechaza con 503 si no hay DONATIONS_WEBHOOK_SECRET configurado', async () => {
      delete process.env.DONATIONS_WEBHOOK_SECRET;
      const donation = await createDonation(tokenA, {
        memberId: memberAId,
      });
      const signed = signCallback({
        payload: {
          gatewayRef: donation.gatewayRef,
          status: 'SUCCEEDED',
          organizationId: orgAId,
        },
      });
      try {
        const res = await signed.send().expect(503);
        expect(res.body.error).toBe('WEBHOOK_NOT_CONFIGURED');
        const unchanged = await db.donation.findUnique({
          where: { id: donation.id },
        });
        expect(unchanged?.status).toBe('PENDING');
      } finally {
        process.env.DONATIONS_WEBHOOK_SECRET = webhookSecret;
      }
    });

    it('rechaza firma inválida con 401 y no modifica la donación', async () => {
      const donation = await createDonation(tokenA, {
        memberId: memberAId,
      });
      const signed = signCallback({
        payload: {
          gatewayRef: donation.gatewayRef,
          status: 'SUCCEEDED',
          organizationId: orgAId,
        },
        secret: 'secreto-equivocado',
      });
      const res = await signed.send().expect(401);
      expect(res.body.message).toContain('Firma');
      const unchanged = await db.donation.findUnique({
        where: { id: donation.id },
      });
      expect(unchanged?.status).toBe('PENDING');
    });

    it('rechaza timestamp fuera de ventana con 401', async () => {
      const donation = await createDonation(tokenA, {
        memberId: memberAId,
      });
      const signed = signCallback({
        payload: {
          gatewayRef: donation.gatewayRef,
          status: 'SUCCEEDED',
          organizationId: orgAId,
        },
        timestamp: Math.floor(Date.now() / 1000) - 3600,
      });
      await signed.send().expect(401);
      const unchanged = await db.donation.findUnique({
        where: { id: donation.id },
      });
      expect(unchanged?.status).toBe('PENDING');
    });

    it('acota por organización: un callback firmado de OrgB no toca donación de OrgA', async () => {
      const donationA = await createDonation(tokenA, {
        memberId: memberAId,
      });
      const signed = signCallback({
        payload: {
          gatewayRef: donationA.gatewayRef,
          status: 'SUCCEEDED',
          organizationId: orgBId,
        },
      });
      await signed.send().expect(404);
      const unchanged = await db.donation.findUnique({
        where: { id: donationA.id },
      });
      expect(unchanged?.status).toBe('PENDING');
    });

    it('valida firma y aplica PENDING -> SUCCEEDED una sola vez; replay responde 409', async () => {
      const beforeCampaign = await db.campaign.findUniqueOrThrow({
        where: { id: campaignAId },
      });
      const donation = await createDonation(tokenA, {
        memberId: memberAId,
        campaignId: campaignAId,
      });
      const payload = {
        gatewayRef: donation.gatewayRef,
        status: 'SUCCEEDED' as const,
        organizationId: orgAId,
      };
      const eventId = `evt-valid-${Date.now()}`;
      const signed = signCallback({ payload, eventId });
      const res = await signed.send().expect(201);
      expect(res.body.status).toBe('SUCCEEDED');

      const afterSuccess = await db.donation.findUniqueOrThrow({
        where: { id: donation.id },
      });
      expect(afterSuccess.status).toBe('SUCCEEDED');
      const campaignAfterSuccess = await db.campaign.findUniqueOrThrow({
        where: { id: campaignAId },
      });
      expect(
        Number(campaignAfterSuccess.currentAmount) -
          Number(beforeCampaign.currentAmount),
      ).toBe(10000);

      // Replay exacto del mismo evento firmado
      const replayRes = await signed.send().expect(409);
      expect(replayRes.body.message).toContain('Replay');

      const campaignAfterReplay = await db.campaign.findUniqueOrThrow({
        where: { id: campaignAId },
      });
      expect(
        Number(campaignAfterReplay.currentAmount) -
          Number(beforeCampaign.currentAmount),
      ).toBe(10000);
    });

    it('permite recuperar FAILED -> SUCCEEDED una vez y nunca baja SUCCEEDED a FAILED', async () => {
      const beforeCampaign = await db.campaign.findUniqueOrThrow({
        where: { id: campaignAId },
      });
      const donation = await createDonation(tokenA, {
        memberId: memberAId,
        campaignId: campaignAId,
      });
      const failed = await signCallback({
        payload: {
          gatewayRef: donation.gatewayRef,
          status: 'FAILED',
          organizationId: orgAId,
        },
      })
        .send()
        .expect(201);
      expect(failed.body.status).toBe('FAILED');

      const succeeded = await signCallback({
        payload: {
          gatewayRef: donation.gatewayRef,
          status: 'SUCCEEDED',
          organizationId: orgAId,
        },
      })
        .send()
        .expect(201);
      expect(succeeded.body.status).toBe('SUCCEEDED');

      const finalDonation = await db.donation.findUniqueOrThrow({
        where: { id: donation.id },
      });
      expect(finalDonation.status).toBe('SUCCEEDED');
      const afterCampaign = await db.campaign.findUniqueOrThrow({
        where: { id: campaignAId },
      });
      expect(
        Number(afterCampaign.currentAmount) -
          Number(beforeCampaign.currentAmount),
      ).toBe(10000);

      // Un FAILED posterior nunca baja un SUCCEEDED ni vuelve a sumar.
      const lateFailed = await signCallback({
        payload: {
          gatewayRef: donation.gatewayRef,
          status: 'FAILED',
          organizationId: orgAId,
        },
      })
        .send()
        .expect(201);
      expect(lateFailed.body.status).toBe('SUCCEEDED');
      const afterLateFailed = await db.campaign.findUniqueOrThrow({
        where: { id: campaignAId },
      });
      expect(
        Number(afterLateFailed.currentAmount) -
          Number(beforeCampaign.currentAmount),
      ).toBe(10000);
    });
  });

  describe('GET /demo-requests', () => {
    it('POST público asigna la organización por defecto y rechaza organizationId del cliente', async () => {
      await request(app.getHttpServer())
        .post('/demo-requests')
        .send({
          name: 'Lead Invalido',
          email: 'invalido@demo.cl',
          org: 'Otra ONG',
          organizationId: orgBId,
        })
        .expect(400);

      const created = await request(app.getHttpServer())
        .post('/demo-requests')
        .send({
          name: 'Lead Publico',
          email: 'publico@demo.cl',
          org: 'ONG Publica',
        })
        .expect(201);

      const row = await db.demoRequest.findUnique({
        where: { id: created.body.id },
      });
      expect(row?.organizationId).toBe(orgAId);
    });

    it('filtra el listado por la organización del JWT', async () => {
      const rowA = await db.demoRequest.create({
        data: {
          organizationId: orgAId,
          name: 'Solo A',
          email: 'solo-a@demo.cl',
          org: 'Org A',
        },
      });
      const rowB = await db.demoRequest.create({
        data: {
          organizationId: orgBId,
          name: 'Solo B',
          email: 'solo-b@demo.cl',
          org: 'Org B',
        },
      });
      const legacyRow = await db.demoRequest.create({
        data: {
          organizationId: null,
          name: 'Legacy sin org',
          email: 'legacy@demo.cl',
          org: 'Legacy',
        },
      });

      const resA = await request(app.getHttpServer())
        .get('/demo-requests')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);
      const idsA = (resA.body as { id: string }[]).map((r) => r.id);
      expect(idsA).toContain(rowA.id);
      expect(idsA).not.toContain(rowB.id);
      expect(idsA).not.toContain(legacyRow.id);

      const resB = await request(app.getHttpServer())
        .get('/demo-requests')
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(200);
      const idsB = (resB.body as { id: string }[]).map((r) => r.id);
      expect(idsB).toContain(rowB.id);
      expect(idsB).not.toContain(rowA.id);
      expect(idsB).not.toContain(legacyRow.id);

      await request(app.getHttpServer()).get('/demo-requests').expect(401);
    });
  });

  describe('PATCH /species/:id', () => {
    it('rechaza organizationId en el cuerpo por whitelist y no mueve la especie', async () => {
      await request(app.getHttpServer())
        .patch(`/species/${speciesAId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ commonName: 'Movida', organizationId: orgBId })
        .expect(400);

      const unchanged = await db.species.findUniqueOrThrow({
        where: { id: speciesAId },
      });
      expect(unchanged.organizationId).toBe(orgAId);
      expect(unchanged.commonName).toBe('Especie A');
    });

    it('no permite editar una especie de otra organización', async () => {
      await request(app.getHttpServer())
        .patch(`/species/${speciesBId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ commonName: 'Hackeada' })
        .expect(404);

      const unchanged = await db.species.findUniqueOrThrow({
        where: { id: speciesBId },
      });
      expect(unchanged.commonName).toBe('Especie B');
      expect(unchanged.organizationId).toBe(orgBId);
    });

    it('actualiza la especie propia manteniendo la organización', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/species/${speciesAId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ commonName: 'Especie A actualizada' })
        .expect(200);
      expect(res.body.organizationId).toBe(orgAId);
      expect(res.body.commonName).toBe('Especie A actualizada');
    });
  });

  describe('P2P', () => {
    it('rechaza crear página P2P con campaña o socio de otra organización', async () => {
      await request(app.getHttpServer())
        .post(`/campaigns/${campaignBId}/p2p`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Cruzada', memberId: memberAId })
        .expect(404);

      await request(app.getHttpServer())
        .post(`/campaigns/${campaignAId}/p2p`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Cruzada', memberId: memberBId })
        .expect(404);

      expect(await db.campaignP2PPage.count()).toBe(0);
    });

    it('crea la página propia, la aísla por tenant y expone solo campos públicos mínimos', async () => {
      const created = await request(app.getHttpServer())
        .post(`/campaigns/${campaignAId}/p2p`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          title: 'Mi Recaudación',
          memberId: memberAId,
          personalGoal: 50000,
        })
        .expect(201);
      expect(created.body.organizationId).toBe(orgAId);
      expect(created.body.campaignId).toBe(campaignAId);
      expect(created.body.memberId).toBe(memberAId);
      const pageId = created.body.id;
      const slug = created.body.slug;

      await request(app.getHttpServer())
        .get(`/campaigns/${campaignAId}/p2p/${pageId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(404);

      // Un aporte P2P exitoso para verificar también la respuesta pública.
      const donation = await createDonation(tokenA, {
        memberId: memberAId,
        campaignId: campaignAId,
        p2pPageId: pageId,
        amount: 5000,
      });
      await signCallback({
        payload: {
          gatewayRef: donation.gatewayRef,
          status: 'SUCCEEDED',
          organizationId: orgAId,
        },
      })
        .send()
        .expect(201);

      const publicRes = await request(app.getHttpServer())
        .get(`/p2p/${slug}`)
        .expect(200);
      expect(Object.keys(publicRes.body).sort()).toEqual([
        'campaign',
        'currentAmount',
        'daysLeft',
        'donations',
        'organization',
        'percentRaised',
        'personalGoal',
        'title',
      ]);
      expect(publicRes.body.member).toBeUndefined();
      expect(publicRes.body.id).toBeUndefined();
      expect(publicRes.body.organizationId).toBeUndefined();
      expect(publicRes.body.campaignId).toBeUndefined();
      expect(publicRes.body.memberId).toBeUndefined();
      expect(Object.keys(publicRes.body.organization).sort()).toEqual([
        'logo',
        'name',
      ]);
      expect(Object.keys(publicRes.body.campaign).sort()).toEqual([
        'description',
        'endDate',
        'name',
      ]);
      expect(publicRes.body.donations).toHaveLength(1);
      expect(Object.keys(publicRes.body.donations[0]).sort()).toEqual([
        'amount',
        'createdAt',
      ]);
      expect(JSON.stringify(publicRes.body)).not.toMatch(
        /@|firstName|lastName|"email"|memberId|organizationId|campaignId/,
      );
    });
  });
});
