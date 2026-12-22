import axios, { type AxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/auth.store';

// El backend toma la organización exclusivamente del JWT y rechaza con 403
// cualquier cabecera x-tenant-id / x-organization-id que apunte a otro tenant.
export const TENANT_HEADER_NAMES = ['x-tenant-id', 'x-organization-id'] as const;

type MutableHeaders = Record<string, unknown> & { delete?: (name: string) => void };

/**
 * Elimina cabeceras de tenant de una petición saliente. La organización
 * efectiva proviene siempre del token de la sesión autenticada, nunca de
 * valores hardcodeados, stale o de otra organización.
 */
export const stripTenantHeaders = (headers: AxiosRequestConfig['headers']): void => {
  if (!headers) return;
  const record = headers as unknown as MutableHeaders;
  const candidates = new Set<string>(TENANT_HEADER_NAMES);

  for (const key of Object.keys(record)) {
    if ((TENANT_HEADER_NAMES as readonly string[]).includes(key.toLowerCase())) {
      candidates.add(key);
    }
  }

  for (const name of candidates) {
    if (typeof record.delete === 'function') record.delete(name);
    delete record[name];
  }
};

// El backend vive detrás del proxy /api/ de nginx (que strippea el prefijo).
// VITE_API_URL permite apuntar a otro origen en dev.
const API_BASE = import.meta.env.VITE_API_URL || '/api';

const client = axios.create({
  baseURL: API_BASE,
});

client.interceptors.request.use((config) => {
  stripTenantHeaders(config.headers);
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Refresh-on-401: cuando un request falla con 401 y tenemos refresh_token,
// intentamos /auth/refresh UNA vez. Si falla, limpiamos todo y mandamos al /login.
let refreshing: Promise<string | null> | null = null;

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || original._retried) {
      return Promise.reject(error);
    }
    const refreshToken = useAuthStore.getState().refreshToken;
    if (!refreshToken) {
      useAuthStore.getState().clearAuth();
      return Promise.reject(error);
    }
    try {
      if (!refreshing) {
        refreshing = axios
          .post(API_BASE + '/auth/refresh',
            { refreshToken }, { headers: { 'Content-Type': 'application/json' } })
          .then((r) => {
            const { access_token, refresh_token } = r.data;
            useAuthStore.getState().updateTokens(access_token, refresh_token);
            return access_token;
          })
          .finally(() => { refreshing = null; });
      }
      const newAccess = await refreshing;
      if (!newAccess) {
        useAuthStore.getState().clearAuth();
        return Promise.reject(error);
      }
      original._retried = true;
      original.headers.Authorization = `Bearer ${newAccess}`;
      return client(original);
    } catch {
      useAuthStore.getState().clearAuth();
      return Promise.reject(error);
    }
  }
);

export default client;
