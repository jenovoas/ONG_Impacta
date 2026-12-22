import { INestApplication } from '@nestjs/common';
import { isValidTrustProxyNetwork, normalizeClientIp } from './net-utils';

export type TrustProxyValue = number | string[];

interface ExpressLikeApp {
  set?: (name: string, value: unknown) => void;
}

/**
 * TRUST_PROXY admite:
 *  - vacío/ausente: 1 salto (nginx de borde -> backend), valor por defecto;
 *  - número entero de saltos confiables (0 desactiva el trust proxy);
 *  - lista separada por comas de IPs/CIDR de proxies confiables.
 * No se acepta `true`/`*` porque confiaría en cualquier X-Forwarded-For.
 */
export function parseTrustProxy(
  raw: string | undefined = process.env.TRUST_PROXY,
): TrustProxyValue {
  const value = (raw ?? '').trim();
  if (!value) return 1;

  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    if (!Number.isSafeInteger(hops) || hops < 0 || hops > 20) {
      throw new Error(
        'TRUST_PROXY inválido: usa un número de saltos entre 0 y 20 o una lista de IPs/CIDR',
      );
    }
    return hops;
  }

  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (
    entries.length === 0 ||
    entries.some((entry) => !isValidTrustProxyNetwork(entry))
  ) {
    throw new Error(
      'TRUST_PROXY inválido: usa un número de saltos o una lista separada por comas de IPs/CIDR (no se permite /0)',
    );
  }
  return entries;
}

export function applyTrustProxySetting(
  instance: ExpressLikeApp | undefined,
  raw: string | undefined = process.env.TRUST_PROXY,
): void {
  if (typeof instance?.set !== 'function') return;
  instance.set('trust proxy', parseTrustProxy(raw));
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
