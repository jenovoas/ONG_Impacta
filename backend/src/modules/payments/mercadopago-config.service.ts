import { Injectable } from '@nestjs/common';
import {
  getAppPublicBaseUrl,
  getMercadoPagoWebhookUrl,
  getPublicApiBaseUrl,
  isGlobalPaymentsEnabled,
  isOrganizationPaymentsEnabled,
  resolveMercadoPagoTestApiConfig,
  resolveMercadoPagoWebhookSecret,
  type MercadoPagoTestApiConfig,
  type TestApiConfigResult,
  type WebhookSecretResult,
} from './mercadopago-config';

export type OrganizationPaymentsActivation =
  | { enabled: true; config: MercadoPagoTestApiConfig }
  | { enabled: false; reason: string };

@Injectable()
export class MercadoPagoConfigService {
  getWebhookSecret(): WebhookSecretResult {
    return resolveMercadoPagoWebhookSecret(process.env);
  }

  getTestApiConfig(): TestApiConfigResult {
    return resolveMercadoPagoTestApiConfig(process.env);
  }

  resolveOrganization(
    organization: {
      id: string;
      slug?: string | null;
      config?: unknown;
    },
    env: NodeJS.ProcessEnv = process.env,
  ): OrganizationPaymentsActivation {
    if (!isGlobalPaymentsEnabled(env)) {
      return { enabled: false, reason: 'payments_global_disabled' };
    }
    if (!isOrganizationPaymentsEnabled(organization, env)) {
      return { enabled: false, reason: 'payments_organization_disabled' };
    }
    const api = resolveMercadoPagoTestApiConfig(env);
    if (!api.ok) return { enabled: false, reason: api.reason };
    return { enabled: true, config: api.config };
  }

  getAppPublicBaseUrl(): string {
    return getAppPublicBaseUrl(process.env);
  }

  getPublicApiBaseUrl(): string {
    return getPublicApiBaseUrl(process.env);
  }

  getWebhookUrl(): string {
    return getMercadoPagoWebhookUrl(process.env);
  }
}
