import { canAssignRole, canManageUser, isUserRole } from './roles';

describe('jerarquía de roles', () => {
  it('reconoce solo roles del catálogo explícito', () => {
    expect(isUserRole('SUPERADMIN')).toBe(true);
    expect(isUserRole('ADMIN')).toBe(true);
    expect(isUserRole('MEMBER')).toBe(true);
    expect(isUserRole('ROOT')).toBe(false);
    expect(isUserRole(undefined)).toBe(false);
  });

  it('ADMIN solo puede asignar roles estrictamente inferiores', () => {
    expect(canAssignRole('ADMIN', 'OPERATOR')).toBe(true);
    expect(canAssignRole('ADMIN', 'MEMBER')).toBe(true);
    expect(canAssignRole('ADMIN', 'VIEWER')).toBe(true);
    expect(canAssignRole('ADMIN', 'ADMIN')).toBe(false);
    expect(canAssignRole('ADMIN', 'SUPERADMIN')).toBe(false);
  });

  it('roles no administrativos no pueden asignar roles', () => {
    expect(canAssignRole('OPERATOR', 'VIEWER')).toBe(false);
    expect(canAssignRole('MEMBER', 'VIEWER')).toBe(false);
    expect(canAssignRole('VIEWER', 'VIEWER')).toBe(false);
  });

  it('SUPERADMIN puede asignar cualquier rol válido', () => {
    expect(canAssignRole('SUPERADMIN', 'SUPERADMIN')).toBe(true);
    expect(canAssignRole('SUPERADMIN', 'ADMIN')).toBe(true);
    expect(canAssignRole('SUPERADMIN', 'VIEWER')).toBe(true);
    expect(canAssignRole('SUPERADMIN', 'INVALID')).toBe(false);
  });

  it('solo puede gestionarse usuarios de rango inferior salvo SUPERADMIN', () => {
    expect(canManageUser('ADMIN', 'OPERATOR')).toBe(true);
    expect(canManageUser('ADMIN', 'ADMIN')).toBe(false);
    expect(canManageUser('ADMIN', 'SUPERADMIN')).toBe(false);
    expect(canManageUser('SUPERADMIN', 'SUPERADMIN')).toBe(true);
    expect(canManageUser('SUPERADMIN', 'ADMIN')).toBe(true);
  });
});
