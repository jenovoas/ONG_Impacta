import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { TenantContextInterceptor } from './tenant-context.interceptor';
import { tenantContextStorage } from '../utils/tenant-context';

describe('TenantContextInterceptor', () => {
  let interceptor: TenantContextInterceptor;

  beforeEach(() => {
    interceptor = new TenantContextInterceptor();
  });

  const makeContext = (
    user: any,
    headers: Record<string, string> = {},
  ): { ctx: ExecutionContext; req: any } => {
    const req: any = { user, headers };
    const ctx = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    } as unknown as ExecutionContext;
    return { ctx, req };
  };

  it('inicializa y propaga tenantContextStorage con el orgId del usuario', async () => {
    const { ctx, req } = makeContext({
      id: 'u1',
      orgId: 'org-alpha',
      role: 'ADMIN',
    });

    let observedOrgId: string | undefined;
    const result$ = interceptor.intercept(ctx, {
      handle: () => {
        observedOrgId = tenantContextStorage.getStore()?.orgId;
        return of({ ok: true });
      },
    });

    const result = await lastValueFrom(result$);
    expect(result).toEqual({ ok: true });
    expect(observedOrgId).toBe('org-alpha');
    expect(req.tenant).toBe('org-alpha');
    expect(tenantContextStorage.getStore()).toBeUndefined();
  });

  it('rechaza acceso cross-tenant cuando x-tenant-id difiere del JWT', () => {
    const { ctx } = makeContext(
      { id: 'u1', orgId: 'org-alpha', role: 'ADMIN' },
      { 'x-tenant-id': 'org-beta' },
    );

    expect(() =>
      interceptor.intercept(ctx, { handle: () => of({ ok: true }) }),
    ).toThrow(ForbiddenException);
  });

  it('rechaza cross-tenant de SUPERADMIN y nunca usa la cabecera como tenant', () => {
    const { ctx, req } = makeContext(
      { id: 'u1', orgId: 'org-alpha', role: 'SUPERADMIN' },
      { 'x-tenant-id': 'org-beta' },
    );

    expect(() =>
      interceptor.intercept(ctx, { handle: () => of({ ok: true }) }),
    ).toThrow(ForbiddenException);
    expect(req.tenant).toBeUndefined();
  });

  it('mantiene el tenant del JWT aunque SUPERADMIN envíe su propia cabecera', async () => {
    const { ctx, req } = makeContext(
      { id: 'u1', orgId: 'org-alpha', role: 'SUPERADMIN' },
      { 'x-tenant-id': 'org-alpha' },
    );

    let observedOrgId: string | undefined;
    await lastValueFrom(
      interceptor.intercept(ctx, {
        handle: () => {
          observedOrgId = tenantContextStorage.getStore()?.orgId;
          return of({ ok: true });
        },
      }),
    );
    expect(observedOrgId).toBe('org-alpha');
    expect(req.tenant).toBe('org-alpha');
  });

  it('rechaza cabeceras dobles si una apunta a otra organización', () => {
    const { ctx } = makeContext(
      { id: 'u1', orgId: 'org-alpha', role: 'ADMIN' },
      { 'x-tenant-id': 'org-alpha', 'x-organization-id': 'org-beta' },
    );
    expect(() =>
      interceptor.intercept(ctx, { handle: () => of({ ok: true }) }),
    ).toThrow(ForbiddenException);
  });

  it('no establece tenantContextStorage en requests sin usuario autenticado', async () => {
    const { ctx, req } = makeContext(undefined);

    let observedStore: unknown = 'not-checked';
    const result$ = interceptor.intercept(ctx, {
      handle: () => {
        observedStore = tenantContextStorage.getStore();
        return of({ public: true });
      },
    });

    await lastValueFrom(result$);
    expect(observedStore).toBeUndefined();
    expect(req.tenant).toBeUndefined();
  });
});
