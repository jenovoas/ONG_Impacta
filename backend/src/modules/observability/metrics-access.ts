import { createHash, timingSafeEqual } from 'crypto';

export const METRICS_TOKEN_ENV = 'METRICS_TOKEN';
export const METRICS_ALLOWED_IPS_ENV = 'METRICS_ALLOWED_IPS';

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Compara el Bearer token en tiempo constante (digests SHA-256 de longitud
 * fija + timingSafeEqual), sin importar la longitud del valor recibido.
 */
export function isMetricsTokenValid(
  authorizationHeader: unknown,
  expectedToken: string | undefined,
): boolean {
  const expected = expectedToken?.trim();
  if (!expected) return false;
  if (typeof authorizationHeader !== 'string') return false;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(authorizationHeader.trim());
  if (!match) return false;
  const provided = match[1];
  return timingSafeEqual(sha256(expected), sha256(provided));
}
