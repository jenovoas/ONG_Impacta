import { ForbiddenException } from '@nestjs/common';

type RequestHeaders = Record<string, string | string[] | undefined> | undefined;

/**
 * La organización efectiva de una petición autenticada SIEMPRE proviene del
 * JWT (user.orgId). Si el cliente envía una cabecera de tenant que apunta a
 * otra organización, se rechaza incluso para SUPERADMIN.
 */
export function assertTenantHeaderMatchesOrg(
  headers: RequestHeaders,
  orgId: string | undefined,
): void {
  const raw = headers?.['x-tenant-id'] ?? headers?.['x-organization-id'];
  if (raw === undefined) return;

  const values = Array.isArray(raw) ? raw : [raw];
  for (const value of values) {
    if (value !== orgId) {
      throw new ForbiddenException('Acceso cross-tenant denegado');
    }
  }
}
