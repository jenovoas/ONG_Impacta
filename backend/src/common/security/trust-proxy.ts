import { INestApplication } from '@nestjs/common';
import { isValidTrustProxyNetwork, normalizeClientIp } from './net-utils';

export type TrustProxyValue = string[];

interface ExpressLikeApp {
  set?: (name: string, value: unknown) => void;
}

/**
 * TRUST_PROXY es una lista separada por comas de IPs/CIDR de proxies
 * confiables (p. ej. `172.24.0.0/16` o `127.0.0.1/32`).
 *
 * Sin valor/vacío NO se confía en ningún proxy: Express usa la IP del socket
 * y nunca lee X-Forwarded-For. No se aceptan conteos de saltos (`1`, `2`, ...)
 * ni `true`/`*`/`/0`, porque un peer no confiable podría falsificar la IP.
 */
export function parseTrustProxy(
  raw: string | undefined = process.env.TRUST_PROXY,
): TrustProxyValue {
  const value = (raw ?? '').trim();
  if (!value) return [];

  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (
    entries.length === 0 ||
    entries.some((entry) => !isValidTrustProxyNetwork(entry))
  ) {
    throw new Error(
      'TRUST_PROXY inválido: usa una lista separada por comas de IPs/CIDR de proxies confiables (no se permiten saltos, true, * ni /0)',
    );
  }
  return entries;
}

export function applyTrustProxySetting(
  instance: ExpressLikeApp | undefined,
  raw: string | undefined = process.env.TRUST_PROXY,
): void {
  if (typeof instance?.set !== 'function') return;
  const trustedProxies = parseTrustProxy(raw);
  // Lista vacía => false: no confiar en ningún proxy ni en X-Forwarded-For.
  instance.set(
    'trust proxy',
    trustedProxies.length > 0 ? trustedProxies : false,
  );
}

export function configureTrustProxy(
  app: INestApplication,
  raw: string | undefined = process.env.TRUST_PROXY,
): void {
  const instance = app.getHttpAdapter().getInstance() as ExpressLikeApp;
  applyTrustProxySetting(instance, raw);
}

export function getClientIp(
  req:
    | {
        ip?: string;
        socket?: { remoteAddress?: string };
        connection?: { remoteAddress?: string };
      }
    | undefined,
): string {
  if (!req) return '';
  const raw =
    req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || '';
  return normalizeClientIp(raw);
}
