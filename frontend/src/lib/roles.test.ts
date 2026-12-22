import { describe, expect, it } from 'vitest';
import {
  ROLE_RANK,
  USER_ROLES,
  canAssignRole,
  canManageUser,
  getAssignableRoles,
  isUserRole,
} from './roles';

describe('role hierarchy helpers', () => {
  it('matches the backend role ranks and catalog', () => {
    expect(USER_ROLES).toEqual(['SUPERADMIN', 'ADMIN', 'OPERATOR', 'MEMBER', 'VIEWER']);
    expect(ROLE_RANK).toEqual({
      SUPERADMIN: 4,
      ADMIN: 3,
      OPERATOR: 2,
      MEMBER: 1,
      VIEWER: 0,
    });
  });

  it('lets SUPERADMIN assign every valid role including SUPERADMIN and ADMIN', () => {
    expect(getAssignableRoles('SUPERADMIN')).toEqual([
      'SUPERADMIN',
      'ADMIN',
      'OPERATOR',
      'MEMBER',
      'VIEWER',
    ]);
    for (const role of USER_ROLES) {
      expect(canAssignRole('SUPERADMIN', role)).toBe(true);
    }
  });

  it('lets ADMIN assign only strictly inferior roles', () => {
    expect(getAssignableRoles('ADMIN')).toEqual(['OPERATOR', 'MEMBER', 'VIEWER']);
    expect(canAssignRole('ADMIN', 'SUPERADMIN')).toBe(false);
    expect(canAssignRole('ADMIN', 'ADMIN')).toBe(false);
    expect(canAssignRole('ADMIN', 'OPERATOR')).toBe(true);
    expect(canAssignRole('ADMIN', 'MEMBER')).toBe(true);
    expect(canAssignRole('ADMIN', 'VIEWER')).toBe(true);
  });

  it('returns no assignable roles for OPERATOR, MEMBER, VIEWER or invalid actors', () => {
    for (const actor of ['OPERATOR', 'MEMBER', 'VIEWER', null, undefined, '', 'UNKNOWN']) {
      expect(getAssignableRoles(actor)).toEqual([]);
    }
  });

  it('validates role catalog membership', () => {
    expect(isUserRole('ADMIN')).toBe(true);
    expect(isUserRole('OWNER')).toBe(false);
    expect(isUserRole(3)).toBe(false);
  });

  it('prevents managing users of equal or higher rank except for SUPERADMIN', () => {
    expect(canManageUser('SUPERADMIN', 'SUPERADMIN')).toBe(true);
    expect(canManageUser('ADMIN', 'ADMIN')).toBe(false);
    expect(canManageUser('ADMIN', 'SUPERADMIN')).toBe(false);
    expect(canManageUser('ADMIN', 'OPERATOR')).toBe(true);
    expect(canManageUser('OPERATOR', 'VIEWER')).toBe(true);
    expect(canManageUser('OPERATOR', 'OPERATOR')).toBe(false);
    expect(canManageUser('VIEWER', 'VIEWER')).toBe(false);
  });
});
