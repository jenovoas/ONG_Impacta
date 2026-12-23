import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

/** Orígenes permitidos por defecto en cualquier entorno. */
export const DEFAULT_ALLOWED_ORIGINS = [
  'https://impacta.pinguinoseguro.cl',
] as const;

/** Orígenes locales aceptados solo fuera de producción. */
export const DEV_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:8085',
] as const;

export interface CorsEnv {
  NODE_ENV?: string;
  CORS_ORIGINS?: string;
}

export function parseConfiguredOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Construye la lista de orígenes permitidos con la misma política de siempre:
 * origen de producción, CORS_ORIGINS explícitos y localhost solo en dev/test.
 */
export function resolveAllowedOrigins(env: CorsEnv = process.env): Set<string> {
  const isProd = env.NODE_ENV === 'production';
  return new Set<string>([
    ...DEFAULT_ALLOWED_ORIGINS,
    ...parseConfiguredOrigins(env.CORS_ORIGINS),
    ...(isProd ? [] : DEV_ALLOWED_ORIGINS),
  ]);
}

export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedOrigins: ReadonlySet<string>,
): boolean {
  return !origin || allowedOrigins.has(origin);
}

/**
 * Validador para `enableCors({ origin })`.
 *
 * Un origen no permitido se rechaza con `callback(null, false)`: el
 * middleware CORS no añade cabeceras permisivas y la petición sigue su curso
 * normal (sin lanzar error ni convertir el preflight en 500).
 */
export function createCorsOriginValidator(
  allowedOrigins: ReadonlySet<string>,
): NonNullable<CorsOptions['origin']> {
  return (origin, callback) => {
    callback(null, isAllowedCorsOrigin(origin, allowedOrigins));
  };
}

export function buildCorsOptions(env: CorsEnv = process.env): CorsOptions {
  return {
    origin: createCorsOriginValidator(resolveAllowedOrigins(env)),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  };
}
