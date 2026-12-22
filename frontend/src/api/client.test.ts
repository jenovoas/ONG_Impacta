import { AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import client, { stripTenantHeaders } from './client';
import { useAuthStore } from '../store/auth.store';

const originalAdapter = client.defaults.adapter;

const restoreAdapter = () => {
  client.defaults.adapter = originalAdapter;
};

afterEach(() => {
  restoreAdapter();
  useAuthStore.getState().clearAuth();
});

describe('HTTP client tenant header isolation', () => {
  it('strips x-tenant-id and x-organization-id from every outgoing request', async () => {
    useAuthStore.setState({
      user: {
        id: 'user-1',
        email: 'admin@org.cl',
        role: 'ADMIN',
        organizationId: 'org-session',
      },
      accessToken: 'token-123',
      refreshToken: 'refresh-123',
    });

    let observedHeaders: Record<string, unknown> = {};

    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const headers = config.headers instanceof AxiosHeaders
        ? config.headers.toJSON()
        : (config.headers as Record<string, unknown>);
      observedHeaders = headers;
      return {
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      } as AxiosResponse;
    };

    await client.get('/users', {
      headers: {
        'x-tenant-id': 'org-ajena',
        'X-Organization-Id': 'org-ajena',
        'X-Tenant-Id': 'org-stale',
        'x-custom-header': 'ok',
      },
    });

    const normalizedKeys = Object.keys(observedHeaders).map((key) => key.toLowerCase());
    expect(normalizedKeys).not.toContain('x-tenant-id');
    expect(normalizedKeys).not.toContain('x-organization-id');
    expect(observedHeaders['x-custom-header'] ?? observedHeaders['X-Custom-Header']).toBe('ok');
    expect(observedHeaders.Authorization ?? observedHeaders.authorization).toBe('Bearer token-123');
  });

  it('removes tenant headers case-insensitively from plain objects and AxiosHeaders', () => {
    const plain = {
      'x-tenant-id': 'other-org',
      'X-Organization-Id': 'other-org',
      Accept: 'application/json',
    };
    stripTenantHeaders(plain);
    expect(plain).toEqual({ Accept: 'application/json' });

    const axiosHeaders = new AxiosHeaders({
      'x-tenant-id': 'other-org',
      'x-organization-id': 'other-org',
      'content-type': 'application/json',
    });
    stripTenantHeaders(axiosHeaders);
    expect(axiosHeaders.has('x-tenant-id')).toBe(false);
    expect(axiosHeaders.has('x-organization-id')).toBe(false);
    expect(axiosHeaders.get('content-type')).toBe('application/json');
  });

  it('does not add tenant headers when the session has no organization', async () => {
    let observedHeaders: Record<string, unknown> = {};
    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      observedHeaders = config.headers instanceof AxiosHeaders
        ? config.headers.toJSON()
        : (config.headers as Record<string, unknown>);
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config } as AxiosResponse;
    };

    await client.get('/organizations/public-stats');

    const normalizedKeys = Object.keys(observedHeaders).map((key) => key.toLowerCase());
    expect(normalizedKeys).not.toContain('x-tenant-id');
    expect(normalizedKeys).not.toContain('x-organization-id');
  });
});
