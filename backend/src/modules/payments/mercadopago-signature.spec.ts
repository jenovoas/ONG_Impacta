import {
  signMercadoPagoReturn,
  signMercadoPagoWebhook,
  verifyMercadoPagoReturnSignature,
  verifyMercadoPagoWebhookSignature,
} from './mercadopago-signature';

describe('mercadopago webhook/return signatures', () => {
  const secret = 'webhook-secret-1234567890';
  const ts = '1700000000';
  const requestId = 'request-abc-123';

  it('verifica firma válida con manifest oficial', () => {
    const v1 = signMercadoPagoWebhook({
      secret,
      dataId: '123456',
      requestId,
      ts,
    });
    expect(
      verifyMercadoPagoWebhookSignature({
        secret,
        signatureHeader: `ts=${ts},v1=${v1}`,
        requestIdHeader: requestId,
        dataId: '123456',
      }),
    ).toBe(true);
  });

  it('normaliza data.id alfanumérico a minúsculas para la firma', () => {
    const v1 = signMercadoPagoWebhook({
      secret,
      dataId: 'abc123',
      requestId,
      ts,
    });
    expect(
      verifyMercadoPagoWebhookSignature({
        secret,
        signatureHeader: `ts=${ts},v1=${v1}`,
        requestIdHeader: requestId,
        dataId: 'ABC123',
      }),
    ).toBe(true);
  });

  it('rechaza firma alterada, data id distinto, request-id ausente o formato inválido', () => {
    const v1 = signMercadoPagoWebhook({
      secret,
      dataId: '123456',
      requestId,
      ts,
    });
    expect(
      verifyMercadoPagoWebhookSignature({
        secret: 'otro-secreto-1234567890',
        signatureHeader: `ts=${ts},v1=${v1}`,
        requestIdHeader: requestId,
        dataId: '123456',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoWebhookSignature({
        secret,
        signatureHeader: `ts=${ts},v1=${v1}`,
        requestIdHeader: requestId,
        dataId: '999999',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoWebhookSignature({
        secret,
        signatureHeader: `ts=${ts},v1=${v1}`,
        requestIdHeader: '',
        dataId: '123456',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoWebhookSignature({
        secret,
        signatureHeader: 'ts=abc,v1=not-hex',
        requestIdHeader: requestId,
        dataId: '123456',
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoWebhookSignature({
        secret,
        signatureHeader: undefined,
        requestIdHeader: requestId,
        dataId: '123456',
      }),
    ).toBe(false);
  });

  it('firma y verifica enlace de retorno propio', () => {
    const signature = signMercadoPagoReturn(secret, 'donation-1');
    expect(
      verifyMercadoPagoReturnSignature({
        secret,
        donationId: 'donation-1',
        signature,
      }),
    ).toBe(true);
    expect(
      verifyMercadoPagoReturnSignature({
        secret,
        donationId: 'donation-2',
        signature,
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoReturnSignature({
        secret,
        donationId: 'donation-1',
        signature: 'f'.repeat(64),
      }),
    ).toBe(false);
  });
});
