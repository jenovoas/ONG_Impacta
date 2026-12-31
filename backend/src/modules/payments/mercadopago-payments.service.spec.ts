import { ConflictException } from '@nestjs/common';
import { MercadoPagoPaymentsService } from './mercadopago-payments.service';
import {
  signMercadoPagoReturn,
  signMercadoPagoWebhook,
} from './mercadopago-signature';

const secret = 'webhook-secret-1234567890';
const apiConfig = {
  environment: 'sandbox' as const,
  accessToken: 'TEST-1234567890abcdef',
  webhookSecret: secret,
};

const donationPending = {
  id: 'donation-1',
  organizationId: 'org-1',
  amount: 15000,
  currency: 'CLP',
  status: 'PENDING',
};

function payment(overrides: Record<string, unknown> = {}) {
  return {
    id: '123456',
    status: 'approved',
    externalReference: 'donation-1',
    transactionAmount: 15000,
    currencyId: 'CLP',
    rawStatus: 'approved',
    ...overrides,
  };
}

function webhookHeaders(dataId: string) {
  const ts = '1700000000';
  const requestId = 'req-1';
  const v1 = signMercadoPagoWebhook({ secret, dataId, requestId, ts });
  return {
    signatureHeader: `ts=${ts},v1=${v1}`,
    requestIdHeader: requestId,
  };
}

describe('MercadoPagoPaymentsService', () => {
  let prisma: any;
  let donationsService: any;
  let configService: any;
  let client: any;
  let service: MercadoPagoPaymentsService;

  beforeEach(() => {
    prisma = {
      donation: { findUnique: jest.fn() },
    };
    donationsService = { confirmDonation: jest.fn() };
    configService = {
      getWebhookSecret: jest.fn().mockReturnValue({ ok: true, secret }),
      getTestApiConfig: jest
        .fn()
        .mockReturnValue({ ok: true, config: apiConfig }),
    };
    client = { getPayment: jest.fn() };
    service = new MercadoPagoPaymentsService(
      prisma,
      donationsService,
      configService,
      client,
    );
  });

  it('rechaza webhook con firma inválida sin consultar ni confirmar', async () => {
    await expect(
      service.handleWebhook({
        signatureHeader: 'ts=1700000000,v1=' + 'f'.repeat(64),
        requestIdHeader: 'req-1',
        body: { type: 'payment', data: { id: '123456' } },
        query: {},
      }),
    ).rejects.toMatchObject({ status: 401 });
    expect(client.getPayment).not.toHaveBeenCalled();
    expect(donationsService.confirmDonation).not.toHaveBeenCalled();
  });

  it('rechaza webhook si falta secreto configurado', async () => {
    configService.getWebhookSecret.mockReturnValue({
      ok: false,
      reason: 'webhook_secret_missing',
    });
    await expect(
      service.handleWebhook({
        ...webhookHeaders('123456'),
        body: { type: 'payment', data: { id: '123456' } },
        query: {},
      }),
    ).rejects.toMatchObject({ status: 503 });
    expect(client.getPayment).not.toHaveBeenCalled();
  });

  it('clave no-test bloquea la llamada saliente del webhook', async () => {
    configService.getTestApiConfig.mockReturnValue({
      ok: false,
      reason: 'access_token_not_test',
    });
    await expect(
      service.handleWebhook({
        ...webhookHeaders('123456'),
        body: { type: 'payment', data: { id: '123456' } },
        query: {},
      }),
    ).rejects.toMatchObject({ status: 503 });
    expect(client.getPayment).not.toHaveBeenCalled();
    expect(donationsService.confirmDonation).not.toHaveBeenCalled();
  });

  it('aprobado marca pagado reutilizando confirmación transaccional', async () => {
    prisma.donation.findUnique.mockResolvedValue(donationPending);
    client.getPayment.mockResolvedValue(payment());
    donationsService.confirmDonation.mockResolvedValue({
      ...donationPending,
      status: 'SUCCEEDED',
      captureId: '123456',
    });

    const result = await service.handleWebhook({
      ...webhookHeaders('123456'),
      body: { type: 'payment', data: { id: '123456' } },
      query: {},
    });

    expect(result).toMatchObject({
      received: true,
      status: 'SUCCEEDED',
      applied: true,
    });
    expect(donationsService.confirmDonation).toHaveBeenCalledWith(
      {
        donationId: 'donation-1',
        captureId: '123456',
        organizationId: 'org-1',
      },
      'SUCCEEDED',
      { eventId: 'mp_payment:123456:SUCCEEDED' },
    );
  });

  it('rechazado deja la donación FAILED sin sumar', async () => {
    prisma.donation.findUnique.mockResolvedValue(donationPending);
    client.getPayment.mockResolvedValue(
      payment({ status: 'rejected', rawStatus: 'rejected' }),
    );
    donationsService.confirmDonation.mockResolvedValue({
      ...donationPending,
      status: 'FAILED',
      captureId: '123456',
    });

    const result = await service.handleWebhook({
      ...webhookHeaders('123456'),
      body: { type: 'payment', data: { id: '123456' } },
      query: {},
    });

    expect(result).toMatchObject({
      received: true,
      status: 'FAILED',
      applied: true,
    });
    expect(donationsService.confirmDonation).toHaveBeenCalledWith(
      expect.objectContaining({ donationId: 'donation-1' }),
      'FAILED',
      { eventId: 'mp_payment:123456:FAILED' },
    );
  });

  it('aprobado verificado tras FAILED con otro pago pasa a SUCCEEDED', async () => {
    prisma.donation.findUnique.mockResolvedValue({
      ...donationPending,
      status: 'FAILED',
      captureId: 'rejected-old',
    });
    client.getPayment.mockResolvedValue(payment({ id: '654321' }));
    donationsService.confirmDonation.mockResolvedValue({
      ...donationPending,
      status: 'SUCCEEDED',
      captureId: '654321',
    });

    const result = await service.handleWebhook({
      ...webhookHeaders('654321'),
      body: { type: 'payment', data: { id: '654321' } },
      query: {},
    });

    expect(result).toMatchObject({
      received: true,
      status: 'SUCCEEDED',
      applied: true,
    });
    expect(donationsService.confirmDonation).toHaveBeenCalledWith(
      {
        donationId: 'donation-1',
        captureId: '654321',
        organizationId: 'org-1',
      },
      'SUCCEEDED',
      { eventId: 'mp_payment:654321:SUCCEEDED' },
    );
  });

  it('rechazado posterior a SUCCEEDED no baja el estado ni re-confirma', async () => {
    prisma.donation.findUnique.mockResolvedValue({
      ...donationPending,
      status: 'SUCCEEDED',
      captureId: 'approved-old',
    });
    client.getPayment.mockResolvedValue(
      payment({ id: '654322', status: 'rejected', rawStatus: 'rejected' }),
    );

    const result = await service.handleWebhook({
      ...webhookHeaders('654322'),
      body: { type: 'payment', data: { id: '654322' } },
      query: {},
    });

    expect(result).toMatchObject({
      received: true,
      status: 'SUCCEEDED',
      applied: false,
    });
    expect(donationsService.confirmDonation).not.toHaveBeenCalled();
  });

  it('aviso repetido no duplica ni re-confirma', async () => {
    prisma.donation.findUnique
      .mockResolvedValueOnce(donationPending)
      .mockResolvedValueOnce({
        ...donationPending,
        status: 'SUCCEEDED',
      });
    client.getPayment.mockResolvedValue(payment());
    donationsService.confirmDonation.mockResolvedValue({
      ...donationPending,
      status: 'SUCCEEDED',
    });
    const input = {
      ...webhookHeaders('123456'),
      body: { type: 'payment', data: { id: '123456' } },
      query: {},
    };

    const first = await service.handleWebhook(input);
    const second = await service.handleWebhook(input);

    expect(first).toMatchObject({ status: 'SUCCEEDED', applied: true });
    expect(second).toMatchObject({
      status: 'SUCCEEDED',
      applied: false,
      duplicate: true,
    });
    expect(donationsService.confirmDonation).toHaveBeenCalledTimes(1);
  });

  it('carrera con conflicto de replay responde idempotente sin duplicar', async () => {
    prisma.donation.findUnique
      .mockResolvedValueOnce(donationPending)
      .mockResolvedValueOnce({ status: 'SUCCEEDED' });
    client.getPayment.mockResolvedValue(payment());
    donationsService.confirmDonation.mockRejectedValue(
      new ConflictException('Replay de webhook detectado'),
    );

    const result = await service.handleWebhook({
      ...webhookHeaders('123456'),
      body: { type: 'payment', data: { id: '123456' } },
      query: {},
    });

    expect(result).toMatchObject({
      status: 'SUCCEEDED',
      applied: false,
      duplicate: true,
    });
  });

  it('monto que no coincide no marca pagado', async () => {
    prisma.donation.findUnique.mockResolvedValue(donationPending);
    client.getPayment.mockResolvedValue(payment({ transactionAmount: 14999 }));

    await expect(
      service.handleWebhook({
        ...webhookHeaders('123456'),
        body: { type: 'payment', data: { id: '123456' } },
        query: {},
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(donationsService.confirmDonation).not.toHaveBeenCalled();
  });

  it('monto con decimales no se acepta como CLP entero', async () => {
    prisma.donation.findUnique.mockResolvedValue(donationPending);
    client.getPayment.mockResolvedValue(
      payment({ transactionAmount: 15000.5 }),
    );

    await expect(
      service.handleWebhook({
        ...webhookHeaders('123456'),
        body: { type: 'payment', data: { id: '123456' } },
        query: {},
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(donationsService.confirmDonation).not.toHaveBeenCalled();
  });

  it('moneda que no coincide no marca pagado', async () => {
    prisma.donation.findUnique.mockResolvedValue(donationPending);
    client.getPayment.mockResolvedValue(payment({ currencyId: 'USD' }));

    await expect(
      service.handleWebhook({
        ...webhookHeaders('123456'),
        body: { type: 'payment', data: { id: '123456' } },
        query: {},
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(donationsService.confirmDonation).not.toHaveBeenCalled();
  });

  it('external_reference desconocida no marca pagado', async () => {
    prisma.donation.findUnique.mockResolvedValue(null);
    client.getPayment.mockResolvedValue(
      payment({ externalReference: 'donation-ajena' }),
    );

    await expect(
      service.handleWebhook({
        ...webhookHeaders('123456'),
        body: { type: 'payment', data: { id: '123456' } },
        query: {},
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(donationsService.confirmDonation).not.toHaveBeenCalled();
  });

  it('retorno con firma propia inválida no consulta MP', async () => {
    const result = await service.handleReturn({
      donationId: 'donation-1',
      signature: 'f'.repeat(64),
      query: { payment_id: '123456' },
    });
    expect(result).toEqual({ ok: false });
    expect(client.getPayment).not.toHaveBeenCalled();
  });

  it('retorno válido consulta GET payment y confirma estado', async () => {
    const signature = signMercadoPagoReturn(secret, 'donation-1');
    prisma.donation.findUnique
      .mockResolvedValueOnce({
        id: 'donation-1',
        captureId: null,
        status: 'PENDING',
      })
      .mockResolvedValueOnce(donationPending)
      .mockResolvedValueOnce({ status: 'SUCCEEDED' });
    client.getPayment.mockResolvedValue(payment());
    donationsService.confirmDonation.mockResolvedValue({
      ...donationPending,
      status: 'SUCCEEDED',
    });

    const result = await service.handleReturn({
      donationId: 'donation-1',
      signature,
      query: { payment_id: '123456' },
    });

    expect(result).toMatchObject({
      ok: true,
      donationId: 'donation-1',
      status: 'SUCCEEDED',
    });
    expect(client.getPayment).toHaveBeenCalledWith(apiConfig, '123456');
  });

  it('status público exige firma propia y devuelve solo estado local', async () => {
    await expect(
      service.getPublicStatus({
        donationId: 'donation-1',
        signature: 'f'.repeat(64),
      }),
    ).rejects.toMatchObject({ status: 401 });

    const signature = signMercadoPagoReturn(secret, 'donation-1');
    prisma.donation.findUnique.mockResolvedValue({
      id: 'donation-1',
      status: 'SUCCEEDED',
      p2pPage: null,
    });
    await expect(
      service.getPublicStatus({ donationId: 'donation-1', signature }),
    ).resolves.toEqual({ id: 'donation-1', status: 'SUCCEEDED' });
  });

  it('status público incluye p2pSlug de la campaña activa para permitir reintento', async () => {
    const signature = signMercadoPagoReturn(secret, 'donation-1');
    prisma.donation.findUnique.mockResolvedValue({
      id: 'donation-1',
      status: 'FAILED',
      p2pPage: { slug: 'reto-camila', status: 'ACTIVE' },
    });
    await expect(
      service.getPublicStatus({ donationId: 'donation-1', signature }),
    ).resolves.toEqual({
      id: 'donation-1',
      status: 'FAILED',
      p2pSlug: 'reto-camila',
    });
  });
});
