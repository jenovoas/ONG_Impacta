import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Test, TestingModule } from '@nestjs/testing';
import { DonationsService } from './donations.service';
import { DatabaseService } from '../../database/database.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { MercadoPagoConfigService } from '../payments/mercadopago-config.service';
import { MercadoPagoClient } from '../payments/mercadopago.client';

const orgId = 'org-1';

function envFileContents(token = 'TEST-1234567890abcdef') {
  return [
    'MERCADOPAGO_ENV=sandbox',
    `MERCADOPAGO_ACCESS_TOKEN=${token}`,
    'MERCADOPAGO_WEBHOOK_SECRET=webhook-secret-1234567890',
  ].join('\n');
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('DonationsService Mercado Pago checkout', () => {
  let service: DonationsService;
  let prisma: any;
  let tempDir: string;
  let envFile: string;
  const originalFetch = global.fetch;
  const originalEnv = {
    envFile: process.env.MERCADOPAGO_ENV_FILE,
    enabled: process.env.PAYMENTS_ENABLED,
    appUrl: process.env.APP_PUBLIC_URL,
    apiUrl: process.env.PAYMENTS_API_PUBLIC_URL,
    webhookUrl: process.env.MERCADOPAGO_WEBHOOK_URL,
  };

  beforeEach(async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'impacta-mp-donations-'));
    envFile = path.join(tempDir, 'mercadopago.env');
    writeFileSync(envFile, envFileContents(), { mode: 0o600 });
    chmodSync(envFile, 0o600);

    process.env.MERCADOPAGO_ENV_FILE = envFile;
    process.env.APP_PUBLIC_URL = 'https://impacta.test';
    delete process.env.PAYMENTS_API_PUBLIC_URL;
    delete process.env.MERCADOPAGO_WEBHOOK_URL;

    prisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: orgId,
          slug: 'impacta',
          name: 'ONG Impacta',
          config: { paymentsEnabled: true },
        }),
      },
      member: { findUnique: jest.fn() },
      campaign: { findUnique: jest.fn() },
      campaignP2PPage: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
      donation: {
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DonationsService,
        { provide: DatabaseService, useValue: prisma },
        { provide: CampaignsService, useValue: { updateBalance: jest.fn() } },
        MercadoPagoConfigService,
        MercadoPagoClient,
      ],
    }).compile();

    service = module.get(DonationsService);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
    global.fetch = originalFetch;
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    restore('MERCADOPAGO_ENV_FILE', originalEnv.envFile);
    restore('PAYMENTS_ENABLED', originalEnv.enabled);
    restore('APP_PUBLIC_URL', originalEnv.appUrl);
    restore('PAYMENTS_API_PUBLIC_URL', originalEnv.apiUrl);
    restore('MERCADOPAGO_WEBHOOK_URL', originalEnv.webhookUrl);
    jest.clearAllMocks();
  });

  it('con pagos apagados crea donación PENDING con referencia local única y sin paymentUrl ni llamada a MP', async () => {
    delete process.env.PAYMENTS_ENABLED;
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'donation-off-1', ...data }),
    );

    const result = await service.create(orgId, {
      amount: 15000,
      currency: 'CLP',
    });

    expect(result.status).toBe('PENDING');
    expect(result.gatewayRef).toMatch(/^local_/);
    expect(result.gatewayRef).not.toMatch(/^mock_ref_/);
    expect((result as any).paymentUrl).toBeUndefined();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(prisma.donation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: 'PENDING',
        amount: 15000,
        currency: 'CLP',
        gatewayRef: expect.stringMatching(/^local_/),
      }),
    });
  });

  it('con pagos activos y token TEST verificado como test_user crea preferencia CLP entero y devuelve init_point', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'donation-uuid-1', ...data }),
    );
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ id: 1, tags: ['normal', 'test_user'] }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: 'pref-1',
          init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref=1',
          sandbox_init_point:
            'https://sandbox.mercadopago.com/checkout/v1/redirect?pref=1',
        }),
      );

    const result = await service.create(orgId, {
      amount: 15000,
      currency: 'CLP',
      payerEmail: 'donante@example.com',
    });

    expect(result.status).toBe('PENDING');
    expect((result as any).paymentUrl).toBe(
      'https://www.mercadopago.cl/checkout/v1/redirect?pref=1',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://api.mercadopago.com/checkout/preferences');
    expect(init.headers.Authorization).toBe('Bearer TEST-1234567890abcdef');
    const body = JSON.parse(init.body);
    expect(body.items).toEqual([
      {
        title: 'Donación a ONG Impacta',
        quantity: 1,
        currency_id: 'CLP',
        unit_price: 15000,
      },
    ]);
    expect(Number.isInteger(body.items[0].unit_price)).toBe(true);
    expect(body.external_reference).toBe('donation-uuid-1');
    expect(body.payer).toEqual({ email: 'donante@example.com' });
    expect(body.notification_url).toBe(
      'https://impacta.test/api/donations/mercadopago/webhook',
    );
    expect(body.back_urls.success).toMatch(
      /^https:\/\/impacta\.test\/api\/donations\/mercadopago\/return\/donation-uuid-1\/[0-9a-f]{64}$/,
    );
    expect(prisma.donation.update).not.toHaveBeenCalled();
  });

  it('acepta APP_USR verificado como test_user y crea preferencia', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    writeFileSync(envFile, envFileContents('APP_USR-123456-abcdef-9999'), {
      mode: 0o600,
    });
    chmodSync(envFile, 0o600);
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'donation-appusr-1', ...data }),
    );
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: 2, tags: ['test_user'] }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: 'pref-appusr',
          init_point:
            'https://www.mercadopago.cl/checkout/v1/redirect?pref=appusr',
        }),
      );

    const result = await service.create(orgId, {
      amount: 5000,
      currency: 'CLP',
    });

    expect((result as any).paymentUrl).toBe(
      'https://www.mercadopago.cl/checkout/v1/redirect?pref=appusr',
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://api.mercadopago.com/checkout/preferences',
    );
  });

  it('ruta pública P2P con pagos apagados responde 503 sin crear donación', async () => {
    delete process.env.PAYMENTS_ENABLED;
    prisma.campaignP2PPage.findFirst.mockResolvedValue({
      id: 'page-1',
      organizationId: orgId,
      campaignId: 'campaign-1',
      organization: {
        id: orgId,
        slug: 'impacta',
        config: { paymentsEnabled: true },
      },
    });

    await expect(
      service.createPublicP2PDonation('reto', { amount: 5000 }),
    ).rejects.toMatchObject({
      status: 503,
      response: { error: 'PAYMENTS_UNAVAILABLE' },
    });
    expect(prisma.donation.create).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('ruta pública P2P devuelve solo paymentUrl y no expone la fila interna', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    prisma.campaignP2PPage.findFirst.mockResolvedValue({
      id: 'page-1',
      organizationId: orgId,
      campaignId: 'campaign-1',
      organization: {
        id: orgId,
        slug: 'impacta',
        config: { paymentsEnabled: true },
      },
    });
    prisma.campaign.findUnique.mockResolvedValue({
      id: 'campaign-1',
      organizationId: orgId,
      name: 'Bosque',
    });
    prisma.campaignP2PPage.findUnique.mockResolvedValue({
      id: 'page-1',
      organizationId: orgId,
      campaignId: 'campaign-1',
      title: 'Reto',
    });
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({
        id: 'donation-public-1',
        organizationId: orgId,
        campaignId: 'campaign-1',
        p2pPageId: 'page-1',
        ...data,
      }),
    );
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: 3, tags: ['test_user'] }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: 'pref-pub-1',
          init_point:
            'https://www.mercadopago.cl/checkout/v1/redirect?pref=pub1',
        }),
      );

    const result = await service.createPublicP2PDonation('reto', {
      amount: 5000,
      payerEmail: 'donante@example.com',
    });

    expect(result).toEqual({
      paymentUrl: 'https://www.mercadopago.cl/checkout/v1/redirect?pref=pub1',
    });
    expect(Object.keys(result)).toEqual(['paymentUrl']);
    expect(JSON.stringify(result)).not.toContain(orgId);
    expect(JSON.stringify(result)).not.toContain('donation-public-1');
    expect(prisma.donation.create).toHaveBeenCalledTimes(1);
  });

  it('con token sin prefijo permitido no llama a MP ni devuelve paymentUrl de cobro', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    writeFileSync(envFile, envFileContents('PROD-token-de-produccion'), {
      mode: 0o600,
    });
    chmodSync(envFile, 0o600);
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'donation-nontest-1', ...data }),
    );

    const result = await service.create(orgId, {
      amount: 15000,
      currency: 'CLP',
    });

    expect(result.status).toBe('PENDING');
    expect((result as any).paymentUrl).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain('PROD-token');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('con APP_USR de cuenta productiva consulta /users/me, rechaza sin preferencia, sin fila huérfana ni fuga del token', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    writeFileSync(envFile, envFileContents('APP_USR-token-de-produccion'), {
      mode: 0o600,
    });
    chmodSync(envFile, 0o600);
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'donation-prod-1', ...data }),
    );
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 99,
        nickname: 'CUENTA_REAL',
        email: 'real@example.com',
        tags: ['normal'],
      }),
    );

    let caught: any;
    try {
      await service.create(orgId, { amount: 15000, currency: 'CLP' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({
      status: 503,
      response: { error: 'PAYMENTS_UNAVAILABLE' },
    });
    expect(prisma.donation.create).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );
    expect(JSON.stringify(caught)).not.toContain('APP_USR');
    expect(JSON.stringify(caught)).not.toContain('real@example.com');
  });

  it('si /users/me falla no crea preferencia en ruta pública P2P', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    prisma.campaignP2PPage.findFirst.mockResolvedValue({
      id: 'page-1',
      organizationId: orgId,
      campaignId: 'campaign-1',
      organization: {
        id: orgId,
        slug: 'impacta',
        config: { paymentsEnabled: true },
      },
    });
    prisma.campaign.findUnique.mockResolvedValue({
      id: 'campaign-1',
      organizationId: orgId,
      name: 'Bosque',
    });
    prisma.campaignP2PPage.findUnique.mockResolvedValue({
      id: 'page-1',
      organizationId: orgId,
      campaignId: 'campaign-1',
      title: 'Reto',
    });
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'donation-public-fail', ...data }),
    );
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'down' }, 500));

    await expect(
      service.createPublicP2PDonation('reto', { amount: 5000 }),
    ).rejects.toMatchObject({
      status: 503,
      response: { error: 'PAYMENTS_UNAVAILABLE' },
    });
    expect(prisma.donation.create).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );
  });

  it('ruta pública P2P con APP_USR de cuenta productiva responde 503 sin insertar donación ni filtrar el token', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    writeFileSync(envFile, envFileContents('APP_USR-token-de-produccion'), {
      mode: 0o600,
    });
    chmodSync(envFile, 0o600);
    prisma.campaignP2PPage.findFirst.mockResolvedValue({
      id: 'page-1',
      organizationId: orgId,
      campaignId: 'campaign-1',
      organization: {
        id: orgId,
        slug: 'impacta',
        config: { paymentsEnabled: true },
      },
    });
    prisma.campaign.findUnique.mockResolvedValue({
      id: 'campaign-1',
      organizationId: orgId,
      name: 'Bosque',
    });
    prisma.campaignP2PPage.findUnique.mockResolvedValue({
      id: 'page-1',
      organizationId: orgId,
      campaignId: 'campaign-1',
      title: 'Reto',
    });
    prisma.donation.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'donation-public-prod', ...data }),
    );
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 99,
        nickname: 'CUENTA_REAL',
        email: 'real@example.com',
        tags: ['normal'],
      }),
    );

    let caught: any;
    try {
      await service.createPublicP2PDonation('reto', { amount: 5000 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({
      status: 503,
      response: { error: 'PAYMENTS_UNAVAILABLE' },
    });
    expect(prisma.donation.create).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );
    expect(JSON.stringify(caught)).not.toContain('APP_USR');
    expect(JSON.stringify(caught)).not.toContain('real@example.com');
  });
});
