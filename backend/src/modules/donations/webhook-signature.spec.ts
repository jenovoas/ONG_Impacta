import {
  buildWebhookSignedPayload,
  isValidWebhookEventId,
  isValidWebhookTimestamp,
  normalizeWebhookSignature,
  signDonationsWebhook,
  verifyDonationsWebhookSignature,
} from './webhook-signature';

describe('webhook-signature', () => {
  const secret = 'test-webhook-secret';
  const timestamp = '1700000000';
  const eventId = 'evt_123456';
  const rawBody = Buffer.from(
    JSON.stringify({
      gatewayRef: 'mock_ref_1',
      status: 'SUCCEEDED',
      organizationId: 'org-1',
    }),
    'utf8',
  );

  it('firma y verifica el cuerpo crudo con HMAC-SHA256', () => {
    const signature = signDonationsWebhook(secret, timestamp, eventId, rawBody);
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(
      verifyDonationsWebhookSignature({
        secret,
        timestamp,
        eventId,
        rawBody,
        signature,
      }),
    ).toBe(true);
    expect(
      verifyDonationsWebhookSignature({
        secret,
        timestamp,
        eventId,
        rawBody,
        signature: `sha256=${signature}`,
      }),
    ).toBe(true);
  });

  it('rechaza firma inválida o cuerpo alterado', () => {
    const signature = signDonationsWebhook(secret, timestamp, eventId, rawBody);
    expect(
      verifyDonationsWebhookSignature({
        secret,
        timestamp,
        eventId,
        rawBody: Buffer.from(rawBody.toString('utf8') + ' ', 'utf8'),
        signature,
      }),
    ).toBe(false);
    expect(
      verifyDonationsWebhookSignature({
        secret: 'other-secret',
        timestamp,
        eventId,
        rawBody,
        signature,
      }),
    ).toBe(false);
    expect(normalizeWebhookSignature('not-a-signature')).toBeNull();
  });

  it('incluye timestamp y eventId en el payload firmado', () => {
    expect(buildWebhookSignedPayload(timestamp, eventId, rawBody)).toBe(
      `${timestamp}.${eventId}.${rawBody.toString('utf8')}`,
    );
  });

  it('valida ventana temporal y eventId', () => {
    expect(isValidWebhookTimestamp('1700000000', 1700000000)).toBe(true);
    expect(isValidWebhookTimestamp('1699999699', 1700000000)).toBe(false);
    expect(isValidWebhookTimestamp('1700000301', 1700000000)).toBe(false);
    expect(isValidWebhookTimestamp('abc', 1700000000)).toBe(false);
    expect(isValidWebhookEventId('evt_123')).toBe(true);
    expect(isValidWebhookEventId('')).toBe(false);
    expect(isValidWebhookEventId('bad\nid')).toBe(false);
  });
});
