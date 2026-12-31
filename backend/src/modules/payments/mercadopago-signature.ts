import { createHmac, timingSafeEqual } from 'node:crypto';

const SIGNATURE_V1_RE = /^[0-9a-fA-F]{64}$/;
const REQUEST_ID_RE = /^[\x21-\x7E]{1,200}$/;
const DATA_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const RETURN_SIGNATURE_RE = /^[0-9a-fA-F]{64}$/;

function parseSignatureHeader(
  header: string | undefined,
): { ts: string; v1: string } | null {
  if (!header) return null;
  let ts: string | null = null;
  let v1: string | null = null;
  for (const rawPart of header.split(',')) {
    const part = rawPart.trim();
    if (!part) return null;
    const separator = part.indexOf('=');
    if (separator <= 0) return null;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 'ts') {
      if (ts !== null || !/^\d{1,20}$/.test(value)) return null;
      ts = value;
    } else if (key === 'v1') {
      if (v1 !== null || !SIGNATURE_V1_RE.test(value)) return null;
      v1 = value;
    }
  }
  if (!ts || !v1) return null;
  return { ts, v1 };
}

export function normalizeMercadoPagoDataId(
  value: string | number | undefined | null,
): string | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (!DATA_ID_RE.test(raw)) return null;
  // Documentación oficial: si data.id es alfanumérico se usa en minúsculas.
  return /^\d+$/.test(raw) ? raw : raw.toLowerCase();
}

export function buildMercadoPagoWebhookManifest(params: {
  dataId: string;
  requestId: string;
  ts: string;
}): string {
  return `id:${params.dataId};request-id:${params.requestId};ts:${params.ts};`;
}

export function signMercadoPagoWebhook(params: {
  secret: string;
  dataId: string;
  requestId: string;
  ts: string;
}): string {
  return createHmac('sha256', params.secret)
    .update(
      buildMercadoPagoWebhookManifest({
        dataId: params.dataId,
        requestId: params.requestId,
        ts: params.ts,
      }),
    )
    .digest('hex');
}

export function verifyMercadoPagoWebhookSignature(params: {
  secret: string;
  signatureHeader: string | undefined;
  requestIdHeader: string | undefined;
  dataId: string | number | undefined | null;
}): boolean {
  if (!params.secret) return false;
  const requestId = params.requestIdHeader?.trim();
  if (!requestId || !REQUEST_ID_RE.test(requestId)) return false;

  const parsed = parseSignatureHeader(params.signatureHeader);
  if (!parsed) return false;

  const dataId = normalizeMercadoPagoDataId(params.dataId);
  if (!dataId) return false;

  const expected = Buffer.from(
    signMercadoPagoWebhook({
      secret: params.secret,
      dataId,
      requestId,
      ts: parsed.ts,
    }),
    'hex',
  );
  const provided = Buffer.from(parsed.v1, 'hex');
  return (
    expected.length === provided.length && timingSafeEqual(expected, provided)
  );
}

export function normalizeReturnSignature(
  signature: string | undefined,
): string | null {
  if (!signature) return null;
  const trimmed = signature.trim();
  return RETURN_SIGNATURE_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

export function signMercadoPagoReturn(
  secret: string,
  donationId: string,
): string {
  return createHmac('sha256', secret)
    .update(`donation-return:${donationId}`)
    .digest('hex');
}

export function verifyMercadoPagoReturnSignature(params: {
  secret: string;
  donationId: string;
  signature: string | undefined;
}): boolean {
  if (!params.secret || !params.donationId) return false;
  const provided = normalizeReturnSignature(params.signature);
  if (!provided) return false;
  const expected = Buffer.from(
    signMercadoPagoReturn(params.secret, params.donationId),
    'hex',
  );
  const actual = Buffer.from(provided, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
