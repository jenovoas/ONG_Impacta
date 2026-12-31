import {
  isMercadoPagoTestUserResponse,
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

const appUsrConfig: MercadoPagoTestApiConfig = {
  ...config,
  accessToken: 'APP_USR-123456-abcdef-9999',
};

const preferenceInput = {
  externalReference: 'd-1',
  title: 'Donación',
  amount: 1000,
  notificationUrl: 'https://impacta.test/hook',
  backUrl: 'https://impacta.test/return',
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function testUserResponse(extra: Record<string, unknown> = {}) {
  return {
    id: 123456,
    nickname: 'TESTUSER123',
    email: 'test@testuser.com',
    tags: ['normal', 'test_user'],
    ...extra,
  };
}

function preferenceResponse(id = 'pref-1') {
  return {
    id,
    init_point: `https://www.mercadopago.cl/checkout/v1/redirect?pref=${id}`,
    sandbox_init_point: `https://sandbox.mercadopago.com/checkout/v1/redirect?pref=${id}`,
  };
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

  it('crea preferencia Checkout Pro con items CLP entero y external_reference tras verificar /users/me', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(jsonResponse(testUserResponse()))
      .mockResolvedValueOnce(jsonResponse(preferenceResponse('pref-123')));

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
      paymentUrl:
        'https://www.mercadopago.cl/checkout/v1/redirect?pref=pref-123',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [meUrl, meInit] = fetchMock.mock.calls[0];
    expect(meUrl).toBe('https://api.mercadopago.com/users/me');
    expect(meInit.method).toBe('GET');
    expect(meInit.headers.Authorization).toBe('Bearer TEST-1234567890abcdef');
    const [url, init] = fetchMock.mock.calls[1];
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

  it('acepta APP_USR- si /users/me confirma test_user', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(jsonResponse(testUserResponse()))
      .mockResolvedValueOnce(jsonResponse(preferenceResponse('pref-app')));

    const result = await client.createPreference(appUsrConfig, preferenceInput);

    expect(result.preferenceId).toBe('pref-app');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer APP_USR-123456-abcdef-9999',
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://api.mercadopago.com/checkout/preferences',
    );
  });

  it.each([
    ['APP_USR-', appUsrConfig],
    ['TEST-', config],
  ])(
    'rechaza %s de una cuenta productiva (sin tag test_user) sin crear preferencia',
    async (_label, candidate) => {
      const fetchMock = global.fetch as jest.Mock;
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          id: 999,
          nickname: 'CUENTA_REAL',
          email: 'cuenta@real.com',
          tags: ['normal'],
        }),
      );

      await expect(
        client.createPreference(candidate, preferenceInput),
      ).rejects.toMatchObject({ code: 'mercadopago_account_not_test' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://api.mercadopago.com/users/me',
      );
    },
  );

  it('rechaza respuesta sin confirmación explícita de test_user (tags ausente, vacío o booleano no documentado)', async () => {
    const responses = [
      { id: 1 },
      { id: 1, tags: [] },
      { id: 1, tags: 'test_user' },
      { id: 1, tags: ['normal'], test_user: true },
    ];
    for (const body of responses) {
      client = new MercadoPagoClient();
      const fetchMock = jest.fn().mockResolvedValueOnce(jsonResponse(body));
      global.fetch = fetchMock;
      await expect(
        client.createPreference(config, preferenceInput),
      ).rejects.toMatchObject({ code: 'mercadopago_account_not_test' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://api.mercadopago.com/users/me',
      );
    }
  });

  it('si /users/me falla no llama a crear preferencia ni a pagos', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ message: 'unauthorized' }, 401),
    );

    await expect(
      client.createPreference(config, preferenceInput),
    ).rejects.toMatchObject({ code: 'mercadopago_http_401' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );

    fetchMock.mockReset();
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    await expect(client.getPayment(config, '123456')).rejects.toMatchObject({
      code: 'mercadopago_network_error',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );
  });

  it('rechaza pago de cuenta productiva sin consultar /v1/payments', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 1, tags: ['normal'] }));

    await expect(
      client.getPayment(appUsrConfig, '987654'),
    ).rejects.toMatchObject({ code: 'mercadopago_account_not_test' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mercadopago.com/users/me',
    );
  });

  it('no llama a fetch si el token no tiene prefijo permitido', async () => {
    await expect(
      client.createPreference(
        { ...config, accessToken: 'PROD-token-real' },
        preferenceInput,
      ),
    ).rejects.toMatchObject({ code: 'mercadopago_access_token_not_test' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('cachea la verificación por huella del token y evita repetir /users/me', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === 'https://api.mercadopago.com/users/me') {
        return jsonResponse(testUserResponse());
      }
      if (url === 'https://api.mercadopago.com/checkout/preferences') {
        return jsonResponse(preferenceResponse('pref-cache'));
      }
      if (url.startsWith('https://api.mercadopago.com/v1/payments/')) {
        return jsonResponse({
          id: 987654,
          status: 'approved',
          external_reference: 'donation-1',
          transaction_amount: 5000,
          currency_id: 'CLP',
        });
      }
      throw new Error(`unexpected ${url} ${init?.method}`);
    });

    await client.createPreference(config, preferenceInput);
    await client.createPreference(config, preferenceInput);
    await client.getPayment(config, '987654');

    const calls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(calls.filter((url) => url.endsWith('/users/me'))).toHaveLength(1);
    expect(
      calls.filter((url) => url.endsWith('/checkout/preferences')),
    ).toHaveLength(2);
    expect(calls.filter((url) => url.includes('/v1/payments/'))).toHaveLength(
      1,
    );

    const otherFetch = jest
      .fn()
      .mockImplementation(async (url: string) =>
        url.endsWith('/users/me')
          ? jsonResponse(testUserResponse())
          : jsonResponse(preferenceResponse('pref-other')),
      );
    global.fetch = otherFetch;
    await client.createPreference(appUsrConfig, preferenceInput);
    expect(
      otherFetch.mock.calls.filter(([url]) =>
        String(url).endsWith('/users/me'),
      ),
    ).toHaveLength(1);
  });

  it('getMe devuelve solo el indicador de prueba y no la respuesta cruda', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(
      jsonResponse(testUserResponse({ email: 'sensible@example.com' })),
    );

    const me = await client.getMe(config);
    expect(me).toEqual({ isTestUser: true });
    expect(JSON.stringify(me)).not.toContain('sensible@example.com');
    expect(isMercadoPagoTestUserResponse({ tags: ['test_user'] })).toBe(true);
    expect(isMercadoPagoTestUserResponse({ tags: ['normal'] })).toBe(false);
    expect(isMercadoPagoTestUserResponse({ test_user: true })).toBe(false);
  });

  it('errores y logs no exponen el token ni datos de la respuesta', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        id: 1,
        nickname: 'CUENTA_REAL',
        email: 'secreto@example.com',
        tags: ['normal'],
      }),
    );

    let caught: unknown;
    try {
      await client.createPreference(appUsrConfig, preferenceInput);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(MercadoPagoClientError);
    const serialized = `${String(caught)} ${JSON.stringify(caught)}`;
    expect(serialized).not.toContain(appUsrConfig.accessToken);
    expect(serialized).not.toContain('APP_USR-');
    expect(serialized).not.toContain('secreto@example.com');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rechaza init_point fuera de dominios *.mercadopago.*', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(jsonResponse(testUserResponse()))
      .mockResolvedValueOnce(
        jsonResponse({
          id: 'pref-1',
          init_point: 'https://evil.example.com/checkout',
        }),
      );
    await expect(
      client.createPreference(config, preferenceInput),
    ).rejects.toThrow(MercadoPagoClientError);
  });

  it('consulta GET /v1/payments/{id} y normaliza campos', async () => {
    const fetchMock = global.fetch as jest.Mock;
    fetchMock
      .mockResolvedValueOnce(jsonResponse(testUserResponse()))
      .mockResolvedValueOnce(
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
    expect(fetchMock).toHaveBeenCalledWith(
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
