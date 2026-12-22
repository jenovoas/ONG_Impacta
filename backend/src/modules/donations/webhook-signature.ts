import { createHmac, timingSafeEqual } from 'crypto';

export const DONATIONS_WEBHOOK_SECRET_ENV = 'DONATIONS_WEBHOOK_SECRET';
export const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300;

export function buildWebhookSignedPayload(
  timestamp: string,
  eventId: string,
  rawBody: Buffer,
): string {
  return `${timestamp}.${eventId}.${rawBody.toString('utf8')}`;
}

export function signDonationsWebhook(
  secret: string,
  timestamp: string,
  eventId: string,
  rawBody: Buffer,
): string {
  return createHmac('sha256', secret)
    .update(buildWebhookSignedPayload(timestamp, eventId, rawBody))
    .digest('hex');
}

export function normalizeWebhookSignature(
  signature: string | undefined,
): string | null {
  if (!signature) return null;
  const trimmed = signature.trim();
  const hex = trimmed.startsWith('sha256=')
    ? trimmed.slice('sha256='.length)
    : trimmed;
  return /^[0-9a-fA-F]{64}$/.test(hex) ? hex.toLowerCase() : null;
}

export function verifyDonationsWebhookSignature(params: {
  secret: string;
  timestamp: string;
  eventId: string;
  rawBody: Buffer;
  signature: string | undefined;
}): boolean {
  const provided = normalizeWebhookSignature(params.signature);
  if (!provided) return false;

  const expected = Buffer.from(
    signDonationsWebhook(
      params.secret,
      params.timestamp,
      params.eventId,
      params.rawBody,
    ),
    'hex',
  );
  const actual = Buffer.from(provided, 'hex');
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function isValidWebhookTimestamp(
  timestamp: string | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!timestamp || !/^\d{1,12}$/.test(timestamp)) return false;
  const value = Number(timestamp);
  if (!Number.isSafeInteger(value)) return false;
  return Math.abs(nowSeconds - value) <= WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS;
}

export function isValidWebhookEventId(
  eventId: string | undefined,
): eventId is string {
  return typeof eventId === 'string' && /^[\x21-\x7E]{1,200}$/.test(eventId);
}
