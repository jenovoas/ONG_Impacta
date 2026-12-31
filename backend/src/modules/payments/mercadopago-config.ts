import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

export const PAYMENTS_ENABLED_ENV = 'PAYMENTS_ENABLED';
export const MERCADOPAGO_ENV_FILE_VAR = 'MERCADOPAGO_ENV_FILE';
export const MERCADOPAGO_ENABLED_ORGS_ENV = 'MERCADOPAGO_ENABLED_ORGS';
export const DEFAULT_MERCADOPAGO_ENV_FILE = path.join(
  homedir(),
  '.config',
  'impacta',
  'mercadopago.env',
);
export const MERCADOPAGO_WEBHOOK_SECRET_MIN_LENGTH = 16;
export const MERCADOPAGO_DEFAULT_PUBLIC_URL =
  'https://impacta.pinguinoseguro.cl';

const MAX_ENV_FILE_BYTES = 64 * 1024;
const PLACEHOLDER_MARKERS = [
  'CHANGEME',
  'CHANGE_ME',
  'PLACEHOLDER',
  'REPLACE_ME',
  'YOUR_',
  'TODO',
  'XXX',
];

export interface MercadoPagoTestApiConfig {
  environment: 'sandbox';
  accessToken: string;
  webhookSecret: string;
}

export type EnvFileLoadResult =
  | { ok: true; path: string; values: Record<string, string> }
  | { ok: false; reason: string };

export type WebhookSecretResult =
  | { ok: true; secret: string }
  | { ok: false; reason: string };

export type TestApiConfigResult =
  | { ok: true; config: MercadoPagoTestApiConfig }
  | { ok: false; reason: string };

function looksLikePlaceholder(value: string): boolean {
  const upper = value.toUpperCase();
  if (upper.includes('<') || upper.includes('>')) return true;
  return PLACEHOLDER_MARKERS.some((marker) => upper.includes(marker));
}

function parseEnvFile(contents: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const rawLine of contents.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) continue;
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function resolveEnvFilePath(env: NodeJS.ProcessEnv): string {
  return env[MERCADOPAGO_ENV_FILE_VAR]?.trim() || DEFAULT_MERCADOPAGO_ENV_FILE;
}

/**
 * Lee las claves SOLO desde un archivo de entorno dedicado, fuera del repo,
 * con permisos 0600 (sin acceso para grupo u otros). Nunca registra valores.
 */
export function loadMercadoPagoEnvFile(
  env: NodeJS.ProcessEnv = process.env,
): EnvFileLoadResult {
  const filePath = resolveEnvFilePath(env);
  let stat;
  try {
    stat = statSync(filePath);
  } catch (error: any) {
    if (error?.code === 'ENOENT') {
      return { ok: false, reason: 'env_file_missing' };
    }
    return { ok: false, reason: 'env_file_unreadable' };
  }

  if (!stat.isFile()) return { ok: false, reason: 'env_file_not_regular' };
  if ((stat.mode & 0o077) !== 0) {
    return { ok: false, reason: 'env_file_permissions' };
  }
  if (typeof process.getuid === 'function' && stat.uid !== process.getuid()) {
    return { ok: false, reason: 'env_file_owner' };
  }
  if (stat.size > MAX_ENV_FILE_BYTES) {
    return { ok: false, reason: 'env_file_too_large' };
  }

  let contents: string;
  try {
    contents = readFileSync(filePath, 'utf8');
  } catch {
    return { ok: false, reason: 'env_file_unreadable' };
  }

  return { ok: true, path: filePath, values: parseEnvFile(contents) };
}

export function resolveMercadoPagoWebhookSecret(
  env: NodeJS.ProcessEnv = process.env,
): WebhookSecretResult {
  const file = loadMercadoPagoEnvFile(env);
  if (!file.ok) return { ok: false, reason: file.reason };

  const secret = file.values.MERCADOPAGO_WEBHOOK_SECRET?.trim() ?? '';
  if (!secret) {
    return { ok: false, reason: 'webhook_secret_missing' };
  }
  if (looksLikePlaceholder(secret)) {
    return { ok: false, reason: 'webhook_secret_placeholder' };
  }
  if (secret.length < MERCADOPAGO_WEBHOOK_SECRET_MIN_LENGTH) {
    return { ok: false, reason: 'webhook_secret_too_short' };
  }
  if (/[\r\n\s]/.test(secret) || secret.length > 512) {
    return { ok: false, reason: 'webhook_secret_invalid' };
  }
  return { ok: true, secret };
}

/**
 * En modo sandbox se aceptan prefijos TEST- y APP_USR- (Checkout Pro crea la
 * cuenta vendedora de prueba automáticamente y su Access Token de prueba usa
 * APP_USR-). El prefijo no acredita que la cuenta sea de prueba: antes de
 * cualquier preferencia o pago el cliente consulta GET /users/me y exige la
 * marca explícita test_user.
 */
export const MERCADOPAGO_TEST_ACCESS_TOKEN_RE =
  /^(?:TEST-|APP_USR-)[A-Za-z0-9._-]{4,}$/;

export function isMercadoPagoTestAccessToken(accessToken: string): boolean {
  return (
    accessToken.length <= 512 &&
    MERCADOPAGO_TEST_ACCESS_TOKEN_RE.test(accessToken)
  );
}

export function resolveMercadoPagoTestApiConfig(
  env: NodeJS.ProcessEnv = process.env,
): TestApiConfigResult {
  const file = loadMercadoPagoEnvFile(env);
  if (!file.ok) return { ok: false, reason: file.reason };

  const environment = file.values.MERCADOPAGO_ENV?.trim().toLowerCase() ?? '';
  if (environment !== 'sandbox') {
    return { ok: false, reason: 'environment_not_sandbox' };
  }

  const accessToken = file.values.MERCADOPAGO_ACCESS_TOKEN?.trim() ?? '';
  if (!accessToken) {
    return { ok: false, reason: 'access_token_missing' };
  }
  if (looksLikePlaceholder(accessToken)) {
    return { ok: false, reason: 'access_token_placeholder' };
  }
  if (!accessToken.startsWith('TEST-') && !accessToken.startsWith('APP_USR-')) {
    return { ok: false, reason: 'access_token_not_test' };
  }
  if (!isMercadoPagoTestAccessToken(accessToken)) {
    return { ok: false, reason: 'access_token_invalid_format' };
  }

  const secret = resolveMercadoPagoWebhookSecret(env);
  if (!secret.ok) return secret;

  return {
    ok: true,
    config: {
      environment: 'sandbox',
      accessToken,
      webhookSecret: secret.secret,
    },
  };
}

export function isGlobalPaymentsEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env[PAYMENTS_ENABLED_ENV]?.trim().toLowerCase() === 'true';
}

export function isOrganizationPaymentsEnabled(
  organization: {
    id: string;
    slug?: string | null;
    config?: unknown;
  },
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!isGlobalPaymentsEnabled(env)) return false;

  const config =
    organization.config &&
    typeof organization.config === 'object' &&
    !Array.isArray(organization.config)
      ? (organization.config as Record<string, unknown>)
      : null;
  if (config?.paymentsEnabled === true) return true;

  const allowlist = (env[MERCADOPAGO_ENABLED_ORGS_ENV] ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return (
    allowlist.includes(organization.id) ||
    Boolean(organization.slug && allowlist.includes(organization.slug))
  );
}

function normalizePublicBaseUrl(raw: string | undefined): string {
  const candidate = raw?.trim() || MERCADOPAGO_DEFAULT_PUBLIC_URL;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('public_url_invalid');
  }
  if (
    (url.protocol !== 'https:' && url.protocol !== 'http:') ||
    url.username ||
    url.password
  ) {
    throw new Error('public_url_invalid');
  }
  return candidate.replace(/\/+$/, '');
}

export function getAppPublicBaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return normalizePublicBaseUrl(env.APP_PUBLIC_URL);
}

export function getPublicApiBaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const explicit = env.PAYMENTS_API_PUBLIC_URL?.trim();
  if (explicit) return normalizePublicBaseUrl(explicit);
  return `${getAppPublicBaseUrl(env)}/api`;
}

export function getMercadoPagoWebhookUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const explicit = env.MERCADOPAGO_WEBHOOK_URL?.trim();
  if (explicit) return normalizePublicBaseUrl(explicit);
  return `${getPublicApiBaseUrl(env)}/donations/mercadopago/webhook`;
}
