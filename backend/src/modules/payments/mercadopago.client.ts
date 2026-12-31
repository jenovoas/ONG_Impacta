import { Injectable } from '@nestjs/common';
import type { MercadoPagoTestApiConfig } from './mercadopago-config';

const MERCADOPAGO_API_BASE_URL = 'https://api.mercadopago.com';
const MERCADOPAGO_REQUEST_TIMEOUT_MS = 10_000;
// Mismo criterio que pinguinoseguro_web: solo dominios reales de Mercado Pago.
const MERCADOPAGO_REDIRECT_HOST_RE =
  /(^|\.)(mercadopago\.(com|cl)|mercadolibre\.com)$/i;
const PAYMENT_ID_RE = /^\d{1,32}$/;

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

@Injectable()
export class MercadoPagoClient {
  async createPreference(
    config: MercadoPagoTestApiConfig,
    input: MercadoPagoPreferenceInput,
  ): Promise<MercadoPagoPreferenceResult> {
    if (!Number.isSafeInteger(input.amount) || input.amount < 1) {
      throw new MercadoPagoClientError('mercadopago_invalid_amount');
    }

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

    // En modo prueba se usa siempre sandbox_init_point; nunca init_point.
    const paymentUrl = validateMercadoPagoRedirectUrl(
      data.sandbox_init_point,
    ).toString();

    return { preferenceId, paymentUrl };
  }

  async getPayment(
    config: MercadoPagoTestApiConfig,
    paymentId: string,
  ): Promise<MercadoPagoPayment> {
    const normalizedId = validatePaymentId(paymentId);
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

  private async call(
    config: MercadoPagoTestApiConfig,
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    if (config.environment !== 'sandbox') {
      throw new MercadoPagoClientError('mercadopago_not_sandbox');
    }
    if (!config.accessToken.startsWith('TEST-')) {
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
