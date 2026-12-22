import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  const createContext = (
    user: any,
    headers: Record<string, string> = {},
    isPublic = false,
    roles?: string[],
  ): ExecutionContext => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key: unknown) => {
        if (key === 'isPublic') return isPublic;
        if (key === 'roles') return roles;
        return undefined;
      });

    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user, headers }),
      }),
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('permite rutas @Public() sin usuario', () => {
    const ctx = createContext(undefined, {}, true, ['ADMIN']);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rechaza peticiones sin usuario autenticado', () => {
    const ctx = createContext(undefined, {}, false, ['ADMIN']);
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it('rechaza rol no autorizado (MEMBER en ruta ADMIN)', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'MEMBER' },
      {},
      false,
      ['ADMIN'],
    );
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it('permite rol autorizado (ADMIN en ruta ADMIN)', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'ADMIN' },
      {},
      false,
      ['ADMIN'],
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('permite SUPERADMIN en cualquier rol requerido', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'SUPERADMIN' },
      {},
      false,
      ['ADMIN'],
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rechaza intento cross-tenant via header x-tenant-id', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'ADMIN' },
      { 'x-tenant-id': 'org-2' },
      false,
      ['ADMIN'],
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rechaza intento cross-tenant via header x-organization-id', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'MEMBER' },
      { 'x-organization-id': 'org-2' },
      false,
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rechaza cross-tenant de SUPERADMIN via x-tenant-id', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'SUPERADMIN' },
      { 'x-tenant-id': 'org-2' },
      false,
      ['ADMIN'],
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('acepta cabecera de tenant que coincide con la organización del token', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'ADMIN' },
      { 'x-tenant-id': 'org-1' },
      false,
      ['ADMIN'],
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rechaza cabeceras dobles si una apunta a otra organización', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'ADMIN' },
      { 'x-tenant-id': 'org-1', 'x-organization-id': 'org-2' },
      false,
      ['ADMIN'],
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rechaza cabeceras dobles si la primera apunta a otra organización', () => {
    const ctx = createContext(
      { id: 'u1', orgId: 'org-1', role: 'ADMIN' },
      { 'x-tenant-id': 'org-2', 'x-organization-id': 'org-1' },
      false,
      ['ADMIN'],
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
