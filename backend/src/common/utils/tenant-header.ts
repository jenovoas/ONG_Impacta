import { ForbiddenException } from '@nestjs/common';

type RequestHeaders = Record<string, string | string[] | undefined> | undefined;

const TENANT_HEADER_NAMES = ['x-tenant-id', 'x-organization-id'] as const;

/**
 * La organización efectiva de una petición autenticada SIEMPRE proviene del
 * JWT (user.orgId). Si el cliente envía una cabecera de tenant que apunta a
 * otra organización, se rechaza incluso para SUPERADMIN. Si llegan ambas
 * cabeceras, cada una debe coincidir con la organización del token.
 */
export function assertTenantHeaderMatchesOrg(
  headers: RequestHeaders,
  orgId: string | undefined,
): void {
  for (const name of TENANT_HEADER_NAMES) {
    const raw = headers?.[name];
    if (raw === undefined) continue;

    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      if (value !== orgId) {
        throw new ForbiddenException('Acceso cross-tenant denegado');
      }
    }
  }
}
