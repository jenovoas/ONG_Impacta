import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  isOrganizationPaymentsEnabled,
  resolveMercadoPagoTestApiConfig,
  resolveMercadoPagoWebhookSecret,
} from './mercadopago-config';
import { MercadoPagoConfigService } from './mercadopago-config.service';

const VALID_ENV = [
  'MERCADOPAGO_ENV=sandbox',
  'MERCADOPAGO_ACCESS_TOKEN=TEST-1234567890abcdef',
  'MERCADOPAGO_WEBHOOK_SECRET=webhook-secret-1234567890',
].join('\n');

describe('mercadopago config', () => {
  let tempDir: string;
  let envFile: string;
  const originalEnvFile = process.env.MERCADOPAGO_ENV_FILE;

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'impacta-mp-env-'));
    envFile = path.join(tempDir, 'mercadopago.env');
    writeFileSync(envFile, VALID_ENV, { mode: 0o600 });
    chmodSync(envFile, 0o600);
    process.env.MERCADOPAGO_ENV_FILE = envFile;
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
    if (originalEnvFile === undefined) {
      delete process.env.MERCADOPAGO_ENV_FILE;
    } else {
      process.env.MERCADOPAGO_ENV_FILE = originalEnvFile;
    }
  });

  it('resuelve config de prueba válida desde archivo 0600', () => {
    const result = resolveMercadoPagoTestApiConfig();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.environment).toBe('sandbox');
      expect(result.config.accessToken).toBe('TEST-1234567890abcdef');
      expect(result.config.webhookSecret).toBe('webhook-secret-1234567890');
    }
  });

  it('acepta access token APP_USR- en sandbox (prefijo de credencial de prueba de Checkout Pro)', () => {
    writeFileSync(
      envFile,
      VALID_ENV.replace('TEST-1234567890abcdef', 'APP_USR-123456-abcdef-9999'),
      { mode: 0o600 },
    );
    const result = resolveMercadoPagoTestApiConfig();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.environment).toBe('sandbox');
      expect(result.config.accessToken).toBe('APP_USR-123456-abcdef-9999');
    }
  });

  it('rechaza access token sin prefijo TEST- ni APP_USR-', () => {
    writeFileSync(
      envFile,
      VALID_ENV.replace('TEST-1234567890abcdef', 'PROD-token-real-9999'),
      { mode: 0o600 },
    );
    const result = resolveMercadoPagoTestApiConfig();
    expect(result).toEqual({ ok: false, reason: 'access_token_not_test' });
  });

  it('rechaza entorno distinto de sandbox', () => {
    writeFileSync(
      envFile,
      VALID_ENV.replace(
        'MERCADOPAGO_ENV=sandbox',
        'MERCADOPAGO_ENV=production',
      ),
      { mode: 0o600 },
    );
    const result = resolveMercadoPagoTestApiConfig();
    expect(result).toEqual({ ok: false, reason: 'environment_not_sandbox' });
  });

  it('rechaza archivo con permisos abiertos', () => {
    chmodSync(envFile, 0o644);
    const result = resolveMercadoPagoTestApiConfig();
    expect(result).toEqual({ ok: false, reason: 'env_file_permissions' });
  });

  it('rechaza secret de webhook corto o placeholder', () => {
    writeFileSync(
      envFile,
      `${VALID_ENV.split('\n')[0]}\n${VALID_ENV.split('\n')[1]}\nMERCADOPAGO_WEBHOOK_SECRET=corto`,
      { mode: 0o600 },
    );
    expect(resolveMercadoPagoWebhookSecret()).toEqual({
      ok: false,
      reason: 'webhook_secret_too_short',
    });

    writeFileSync(
      envFile,
      `${VALID_ENV.split('\n')[0]}\n${VALID_ENV.split('\n')[1]}\nMERCADOPAGO_WEBHOOK_SECRET=CAMBIAME-CHANGEME-1234`,
      { mode: 0o600 },
    );
    expect(resolveMercadoPagoWebhookSecret()).toEqual({
      ok: false,
      reason: 'webhook_secret_placeholder',
    });
  });

  it('rechaza token placeholder aunque tenga prefijo TEST- o APP_USR-', () => {
    writeFileSync(
      envFile,
      VALID_ENV.replace('TEST-1234567890abcdef', 'TEST-CHANGEME-PLACEHOLDER'),
      { mode: 0o600 },
    );
    const result = resolveMercadoPagoTestApiConfig();
    expect(result).toEqual({ ok: false, reason: 'access_token_placeholder' });

    writeFileSync(
      envFile,
      VALID_ENV.replace('TEST-1234567890abcdef', 'APP_USR-PLACEHOLDER-1234'),
      { mode: 0o600 },
    );
    expect(resolveMercadoPagoTestApiConfig()).toEqual({
      ok: false,
      reason: 'access_token_placeholder',
    });
  });

  it('exige bandera global y bandera por organización (config o allowlist)', () => {
    const previousEnabled = process.env.PAYMENTS_ENABLED;
    const previousAllowlist = process.env.MERCADOPAGO_ENABLED_ORGS;
    const org = {
      id: 'org-1',
      slug: 'impacta',
      config: { paymentsEnabled: true },
    };

    delete process.env.PAYMENTS_ENABLED;
    delete process.env.MERCADOPAGO_ENABLED_ORGS;
    expect(isOrganizationPaymentsEnabled(org)).toBe(false);

    process.env.PAYMENTS_ENABLED = 'true';
    expect(isOrganizationPaymentsEnabled(org)).toBe(true);
    expect(
      isOrganizationPaymentsEnabled({ id: 'org-2', slug: 'otra', config: {} }),
    ).toBe(false);

    process.env.MERCADOPAGO_ENABLED_ORGS = 'otra';
    expect(
      isOrganizationPaymentsEnabled({ id: 'org-2', slug: 'otra', config: {} }),
    ).toBe(true);

    if (previousEnabled === undefined) delete process.env.PAYMENTS_ENABLED;
    else process.env.PAYMENTS_ENABLED = previousEnabled;
    if (previousAllowlist === undefined) {
      delete process.env.MERCADOPAGO_ENABLED_ORGS;
    } else {
      process.env.MERCADOPAGO_ENABLED_ORGS = previousAllowlist;
    }
  });

  it('service resolveOrganization apagado por defecto aunque org esté marcada', () => {
    const previousEnabled = process.env.PAYMENTS_ENABLED;
    delete process.env.PAYMENTS_ENABLED;
    const service = new MercadoPagoConfigService();
    const org = {
      id: 'org-1',
      slug: 'impacta',
      config: { paymentsEnabled: true },
    };
    expect(service.resolveOrganization(org)).toEqual({
      enabled: false,
      reason: 'payments_global_disabled',
    });
    if (previousEnabled === undefined) delete process.env.PAYMENTS_ENABLED;
    else process.env.PAYMENTS_ENABLED = previousEnabled;
  });
});
