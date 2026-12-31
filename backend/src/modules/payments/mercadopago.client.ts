import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  isMercadoPagoTestAccessToken,
  type MercadoPagoTestApiConfig,
} from './mercadopago-config';

const MERCADOPAGO_API_BASE_URL = 'https://api.mercadopago.com';
const MERCADOPAGO_REQUEST_TIMEOUT_MS = 10_000;
// Mismo criterio que pinguinoseguro_web: solo dominios reales de Mercado Pago.
const MERCADOPAGO_REDIRECT_HOST_RE =
  /(^|\.)(mercadopago\.(com|cl)|mercadolibre\.com)$/i;
const PAYMENT_ID_RE = /^\d{1,32}$/;
// Los ids de preapproval de MP son numéricos, pero se acepta un subconjunto
// alfanumérico seguro (sin / . ? # ni espacios) para no romper con formatos
// nuevos y evitar inyección de rutas.
const PREAPPROVAL_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const PREAPPROVAL_STATUSES = new Set([
  'pending',
  'authorized',
  'paused',
  'cancelled',
]);

export class MercadoPagoClientError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(code: string, status?: number) {
    super(code);
    this.name = 'MercadoPagoClientError';
    this.code = code;
    this.status = status;
  }
}

export interface MercadoPagoPreferenceInput {
  externalReference: string;
  title: string;
  amount: number;
  payerEmail?: string;
  notificationUrl: string;
  backUrl: string;
}

export interface MercadoPagoPreferenceResult {
  preferenceId: string;
  paymentUrl: string;
}

export interface MercadoPagoPayment {
  id: string;
  status: string;
  externalReference: string | null;
  transactionAmount: unknown;
  currencyId: string;
  rawStatus: string;
}

export interface MercadoPagoUserProfile {
  isTestUser: boolean;
}

/**
 * Solo una respuesta de GET /users/me con `tags` como arreglo que contenga
 * explícitamente "test_user" acredita una cuenta de prueba. No se infiere por
 * prefijo del token, nickname, email ni por un campo booleano no documentado.
 */
export function isMercadoPagoTestUserResponse(
  data: Record<string, unknown>,
): boolean {
  return (
    Array.isArray(data.tags) && data.tags.some((tag) => tag === 'test_user')
  );
}

function fingerprintAccessToken(accessToken: string): string {
  return createHash('sha256').update(accessToken).digest('hex');
}

/** Frecuencia de cobro recurrente en meses (mensual/trimestral/anual). */
export type MercadoPagoPreapprovalFrequency = 1 | 3 | 12;

export interface MercadoPagoPreapprovalInput {
  reason: string;
  externalReference: string;
  payerEmail: string;
  backUrl: string;
  amount: number;
  frequency: MercadoPagoPreapprovalFrequency;
}

export interface MercadoPagoPreapproval {
  id: string;
  /** Estado crudo de MP en minúsculas: pending|authorized|paused|cancelled. */
  status: string;
  externalReference: string | null;
  initPoint: string | null;
  sandboxInitPoint: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateMercadoPagoRedirectUrl(raw: unknown): URL {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new MercadoPagoClientError('mercadopago_redirect_url_missing');
  }
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new MercadoPagoClientError('mercadopago_redirect_url_invalid');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !MERCADOPAGO_REDIRECT_HOST_RE.test(url.hostname)
  ) {
    throw new MercadoPagoClientError('mercadopago_redirect_url_invalid');
  }
  return url;
}

function asIdString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isSafeInteger(value)) {
    return String(value);
  }
  return '';
}

function validatePaymentId(value: string): string {
  const normalized = value.trim();
  if (!PAYMENT_ID_RE.test(normalized)) {
    throw new MercadoPagoClientError('mercadopago_invalid_payment_id');
  }
  return normalized;
}

function validatePreapprovalId(value: string): string {
  const normalized = value.trim();
  if (!PREAPPROVAL_ID_RE.test(normalized)) {
    throw new MercadoPagoClientError('mercadopago_invalid_preapproval_id');
  }
  return normalized;
}

function asOptionalUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  return validateMercadoPagoRedirectUrl(value).toString();
}

function asNullableReference(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  return value.trim();
}

/**
 * Valida el estado de un preapproval. Valores según la API v1 de Suscripciones
 * de Mercado Pago (pending/authorized/paused/cancelled); la documentación
 * oficial devolvió 403 al verificar, así que se conservan los valores del
 * contrato usado por el adaptador de referencia; se acepta además la variante
 * ortográfica 'canceled' (una L) que MP ha usado históricamente.
 */
function normalizePreapprovalStatus(value: unknown): string {
  const status = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (status === 'canceled') return 'cancelled';
  if (!PREAPPROVAL_STATUSES.has(status)) {
    throw new MercadoPagoClientError('mercadopago_preapproval_status_invalid');
  }
  return status;
}

function parsePreapproval(
  data: Record<string, unknown>,
  expectedId?: string,
): MercadoPagoPreapproval {
  const id = asIdString(data.id);
  if (!id) {
    throw new MercadoPagoClientError('mercadopago_preapproval_missing');
  }
  if (expectedId !== undefined && id !== expectedId) {
    throw new MercadoPagoClientError('mercadopago_preapproval_id_mismatch');
  }
  return {
    id,
    status: normalizePreapprovalStatus(data.status),
    externalReference: asNullableReference(data.external_reference),
    initPoint: asOptionalUrl(data.init_point),
    sandboxInitPoint: asOptionalUrl(data.sandbox_init_point),
  };
}

@Injectable()
export class MercadoPagoClient {
  // Resultado de GET /users/me por huella SHA-256 del token; nunca guarda el
  // token en claro ni la respuesta cruda.
  private readonly testAccountCache = new Map<string, boolean>();

  async getMe(
    config: MercadoPagoTestApiConfig,
  ): Promise<MercadoPagoUserProfile> {
    const data = await this.call(config, 'GET', '/users/me');
    return { isTestUser: isMercadoPagoTestUserResponse(data) };
  }

  /**
   * Confirma que la cuenta vendedora sea de prueba (marca `test_user` en
   * GET /users/me). El resultado se cachea por huella del token: un `true`
   * cacheado retorna de inmediato y un `false` cacheado lanza sin volver a
   * llamar a la API. Lanza MercadoPagoClientError si la cuenta no queda
   * confirmada; nunca expone el token ni la respuesta cruda.
   */
  async ensureTestAccount(config: MercadoPagoTestApiConfig): Promise<void> {
    if (config.environment !== 'sandbox') {
      throw new MercadoPagoClientError('mercadopago_not_sandbox');
    }
    if (!isMercadoPagoTestAccessToken(config.accessToken)) {
      throw new MercadoPagoClientError('mercadopago_access_token_not_test');
    }

    const fingerprint = fingerprintAccessToken(config.accessToken);
    const cached = this.testAccountCache.get(fingerprint);
    if (cached === true) return;
    if (cached === false) {
      throw new MercadoPagoClientError('mercadopago_account_not_test');
    }

    const profile = await this.getMe(config);
    this.testAccountCache.set(fingerprint, profile.isTestUser);
    if (!profile.isTestUser) {
      throw new MercadoPagoClientError('mercadopago_account_not_test');
    }
  }

  async createPreference(
    config: MercadoPagoTestApiConfig,
    input: MercadoPagoPreferenceInput,
  ): Promise<MercadoPagoPreferenceResult> {
    if (!Number.isSafeInteger(input.amount) || input.amount < 1) {
      throw new MercadoPagoClientError('mercadopago_invalid_amount');
    }
    await this.ensureTestAccount(config);

    const body: Record<string, unknown> = {
      items: [
        {
          title: input.title.slice(0, 256),
          quantity: 1,
          currency_id: 'CLP',
          unit_price: input.amount,
        },
      ],
      ...(input.payerEmail ? { payer: { email: input.payerEmail } } : {}),
      external_reference: input.externalReference,
      notification_url: input.notificationUrl,
      back_urls: {
        success: input.backUrl,
        failure: input.backUrl,
        pending: input.backUrl,
      },
    };

    const data = await this.call(config, 'POST', '/checkout/preferences', body);
    const preferenceId = asIdString(data.id);
    if (!preferenceId) {
      throw new MercadoPagoClientError('mercadopago_preference_missing');
    }

    // Checkout Pro con cuenta vendedora de prueba: la referencia oficial pide
    // usar init_point y no sandbox_init_point ("Do not use this parameter").
    const paymentUrl = validateMercadoPagoRedirectUrl(
      data.init_point,
    ).toString();

    return { preferenceId, paymentUrl };
  }

  async getPayment(
    config: MercadoPagoTestApiConfig,
    paymentId: string,
  ): Promise<MercadoPagoPayment> {
    const normalizedId = validatePaymentId(paymentId);
    await this.ensureTestAccount(config);
    const data = await this.call(config, 'GET', `/v1/payments/${normalizedId}`);
    const returnedId = asIdString(data.id);
    if (!returnedId || returnedId !== normalizedId) {
      throw new MercadoPagoClientError('mercadopago_payment_id_mismatch');
    }
    const rawStatus =
      typeof data.status === 'string' ? data.status.trim().toLowerCase() : '';
    if (!rawStatus) {
      throw new MercadoPagoClientError('mercadopago_payment_status_missing');
    }
    const rawReference = data.external_reference;
    const externalReference =
      typeof rawReference === 'string' && rawReference.trim()
        ? rawReference.trim()
        : null;
    const currencyId =
      typeof data.currency_id === 'string'
        ? data.currency_id.trim().toUpperCase()
        : '';

    return {
      id: normalizedId,
      status: rawStatus,
      externalReference,
      transactionAmount: data.transaction_amount,
      currencyId,
      rawStatus,
    };
  }

  /**
   * Crea una Suscripción (preapproval) de MP para aportes mensuales. MP crea
   * el preapproval en estado 'pending' por defecto, por lo que no se envía
   * `status`. La URL de autorización se devuelve tipada y validada contra los
   * dominios reales de MP (mercadopago.com/cl, mercadolibre.com); el portal
   * nunca ve PAN/CVV.
   */
  async createPreapproval(
    config: MercadoPagoTestApiConfig,
    input: MercadoPagoPreapprovalInput,
  ): Promise<MercadoPagoPreapproval> {
    if (!Number.isSafeInteger(input.amount) || input.amount < 1) {
      throw new MercadoPagoClientError('mercadopago_invalid_amount');
    }
    if (![1, 3, 12].includes(input.frequency)) {
      throw new MercadoPagoClientError('mercadopago_invalid_frequency');
    }
    const payerEmail =
      typeof input.payerEmail === 'string' ? input.payerEmail.trim() : '';
    if (!payerEmail || /\s/.test(payerEmail)) {
      throw new MercadoPagoClientError('mercadopago_invalid_payer_email');
    }
    const externalReference =
      typeof input.externalReference === 'string'
        ? input.externalReference.trim()
        : '';
    if (!externalReference) {
      throw new MercadoPagoClientError(
        'mercadopago_external_reference_missing',
      );
    }
    const backUrl =
      typeof input.backUrl === 'string' ? input.backUrl.trim() : '';
    if (!backUrl) {
      throw new MercadoPagoClientError('mercadopago_back_url_missing');
    }
    const reason =
      typeof input.reason === 'string' ? input.reason.trim().slice(0, 256) : '';

    await this.ensureTestAccount(config);

    const body: Record<string, unknown> = {
      reason,
      external_reference: externalReference,
      payer_email: payerEmail,
      back_url: backUrl,
      auto_recurring: {
        frequency: input.frequency,
        frequency_type: 'months',
        transaction_amount: input.amount,
        currency_id: 'CLP',
      },
    };

    const data = await this.call(config, 'POST', '/preapproval', body);
    return parsePreapproval(data);
  }

  /** Consulta un preapproval; el id devuelto debe coincidir con el pedido. */
  async getPreapproval(
    config: MercadoPagoTestApiConfig,
    preapprovalId: string,
  ): Promise<MercadoPagoPreapproval> {
    const normalizedId = validatePreapprovalId(preapprovalId);
    await this.ensureTestAccount(config);
    const data = await this.call(config, 'GET', `/preapproval/${normalizedId}`);
    return parsePreapproval(data, normalizedId);
  }

  /** Pausa la suscripción en MP ({ status: 'paused' }). */
  async pausePreapproval(
    config: MercadoPagoTestApiConfig,
    preapprovalId: string,
  ): Promise<MercadoPagoPreapproval> {
    return this.updatePreapprovalStatus(config, preapprovalId, 'paused');
  }

  /** Reanuda la suscripción en MP ({ status: 'authorized' }). */
  async resumePreapproval(
    config: MercadoPagoTestApiConfig,
    preapprovalId: string,
  ): Promise<MercadoPagoPreapproval> {
    return this.updatePreapprovalStatus(config, preapprovalId, 'authorized');
  }

  /** Cancela la suscripción en MP ({ status: 'cancelled' }). */
  async cancelPreapproval(
    config: MercadoPagoTestApiConfig,
    preapprovalId: string,
  ): Promise<MercadoPagoPreapproval> {
    return this.updatePreapprovalStatus(config, preapprovalId, 'cancelled');
  }

  private async updatePreapprovalStatus(
    config: MercadoPagoTestApiConfig,
    preapprovalId: string,
    status: 'paused' | 'authorized' | 'cancelled',
  ): Promise<MercadoPagoPreapproval> {
    const normalizedId = validatePreapprovalId(preapprovalId);
    await this.ensureTestAccount(config);
    const data = await this.call(
      config,
      'PUT',
      `/preapproval/${normalizedId}`,
      {
        status,
      },
    );
    const updated = parsePreapproval(data, normalizedId);
    // Solo se devuelve si MP confirma el estado pedido.
    if (updated.status !== status) {
      throw new MercadoPagoClientError(
        'mercadopago_preapproval_status_mismatch',
      );
    }
    return updated;
  }

  private async call(
    config: MercadoPagoTestApiConfig,
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    if (config.environment !== 'sandbox') {
      throw new MercadoPagoClientError('mercadopago_not_sandbox');
    }
    if (!isMercadoPagoTestAccessToken(config.accessToken)) {
      throw new MercadoPagoClientError('mercadopago_access_token_not_test');
    }
    if (typeof fetch !== 'function') {
      throw new MercadoPagoClientError('mercadopago_fetch_unavailable');
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      MERCADOPAGO_REQUEST_TIMEOUT_MS,
    );
    let response: Response;
    try {
      response = await fetch(`${MERCADOPAGO_API_BASE_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });
    } catch {
      throw new MercadoPagoClientError('mercadopago_network_error');
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new MercadoPagoClientError(
        `mercadopago_http_${response.status}`,
        response.status,
      );
    }

    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      throw new MercadoPagoClientError('mercadopago_invalid_json_response');
    }
    if (!isRecord(parsed)) {
      throw new MercadoPagoClientError('mercadopago_invalid_response');
    }
    return parsed;
  }
}
