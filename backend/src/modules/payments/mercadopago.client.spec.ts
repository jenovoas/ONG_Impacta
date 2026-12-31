import {
  MercadoPagoClient,
  MercadoPagoClientError,
  validateMercadoPagoRedirectUrl,
} from './mercadopago.client';
import type { MercadoPagoTestApiConfig } from './mercadopago-config';

const config: MercadoPagoTestApiConfig = {
  environment: 'sandbox',
  accessToken: 'TEST-1234567890abcdef',
  webhookSecret: 'webhook-secret-1234567890',
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('MercadoPagoClient', () => {
  const originalFetch = global.fetch;
  let client: MercadoPagoClient;

  beforeEach(() => {
    client = new MercadoPagoClient();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('crea preferencia Checkout Pro con items CLP entero y external_reference', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      jsonResponse({
        id: 'pref-123',
        init_point: 'https://www.mercadopago.cl/checkout/v1/redirect?pref=1',
        sandbox_init_point:
          'https://sandbox.mercadopago.com/checkout/v1/redirect?pref=1',
      }),
    );

    const result = await client.createPreference(config, {
      externalReference: 'donation-uuid-1',
      title: 'Donación a Impacta',
      amount: 15000,
      payerEmail: 'donante@example.com',
      notificationUrl: 'https://impacta.test/api/donations/mercadopago/webhook',
      backUrl:
        'https://impacta.test/api/donations/mercadopago/return/donation-uuid-1/sig',
    });

    expect(result).toEqual({
      preferenceId: 'pref-123',
      paymentUrl: 'https://sandbox.mercadopago.com/checkout/v1/redirect?pref=1',
    });
    const fetchMock = global.fetch as jest.Mock;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.mercadopago.com/checkout/preferences');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer TEST-1234567890abcdef');
    const body = JSON.parse(init.body);
    expect(body.items).toEqual([
      {
        title: 'Donación a Impacta',
        quantity: 1,
        currency_id: 'CLP',
        unit_price: 15000,
      },
    ]);
    expect(body.external_reference).toBe('donation-uuid-1');
    expect(body.payer).toEqual({ email: 'donante@example.com' });
    expect(body.notification_url).toBe(
      'https://impacta.test/api/donations/mercadopago/webhook',
    );
    expect(body.back_urls).toEqual({
      success:
        'https://impacta.test/api/donations/mercadopago/return/donation-uuid-1/sig',
      failure:
        'https://impacta.test/api/donations/mercadopago/return/donation-uuid-1/sig',
      pending:
        'https://impacta.test/api/donations/mercadopago/return/donation-uuid-1/sig',
    });
  });

  it('no llama a fetch si el token no es de prueba', async () => {
    await expect(
      client.createPreference(
        { ...config, accessToken: 'APP_USR-token-real' },
        {
          externalReference: 'd-1',
          title: 'Donación',
          amount: 1000,
          notificationUrl: 'https://impacta.test/hook',
          backUrl: 'https://impacta.test/return',
        },
      ),
    ).rejects.toMatchObject({ code: 'mercadopago_access_token_not_test' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('rechaza sandbox_init_point fuera de dominios *.mercadopago.*', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      jsonResponse({
        id: 'pref-1',
        sandbox_init_point: 'https://evil.example.com/checkout',
      }),
    );
    await expect(
      client.createPreference(config, {
        externalReference: 'd-1',
        title: 'Donación',
        amount: 1000,
        notificationUrl: 'https://impacta.test/hook',
        backUrl: 'https://impacta.test/return',
      }),
    ).rejects.toThrow(MercadoPagoClientError);
  });

  it('consulta GET /v1/payments/{id} y normaliza campos', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      jsonResponse({
        id: 987654,
        status: 'approved',
        external_reference: 'donation-1',
        transaction_amount: 5000,
        currency_id: 'CLP',
      }),
    );
    const payment = await client.getPayment(config, '987654');
    expect(payment).toMatchObject({
      id: '987654',
      status: 'approved',
      externalReference: 'donation-1',
      transactionAmount: 5000,
      currencyId: 'CLP',
    });
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.mercadopago.com/v1/payments/987654',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('rechaza id de pago no numérico sin llamar a fetch', async () => {
    await expect(client.getPayment(config, '../etc')).rejects.toMatchObject({
      code: 'mercadopago_invalid_payment_id',
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('valida hosts de redirección de Mercado Pago (solo dominios reales)', () => {
    expect(
      validateMercadoPagoRedirectUrl('https://sandbox.mercadopago.com/checkout')
        .hostname,
    ).toBe('sandbox.mercadopago.com');
    expect(
      validateMercadoPagoRedirectUrl('https://www.mercadopago.cl/checkout')
        .hostname,
    ).toBe('www.mercadopago.cl');
    expect(
      validateMercadoPagoRedirectUrl('https://mercadopago.com/checkout')
        .hostname,
    ).toBe('mercadopago.com');
    expect(
      validateMercadoPagoRedirectUrl('https://www.mercadolibre.com/checkout')
        .hostname,
    ).toBe('www.mercadolibre.com');
    expect(() =>
      validateMercadoPagoRedirectUrl('https://mercadopago.evil.com/x'),
    ).toThrow(MercadoPagoClientError);
    expect(() =>
      validateMercadoPagoRedirectUrl('https://mercadopago.com.evil.com/x'),
    ).toThrow(MercadoPagoClientError);
    expect(() =>
      validateMercadoPagoRedirectUrl('https://notmercadopago.com/x'),
    ).toThrow(MercadoPagoClientError);
    expect(() =>
      validateMercadoPagoRedirectUrl('https://mercadolibre.com.evil.com/x'),
    ).toThrow(MercadoPagoClientError);
    expect(() =>
      validateMercadoPagoRedirectUrl('http://sandbox.mercadopago.com/x'),
    ).toThrow(MercadoPagoClientError);
  });
});
