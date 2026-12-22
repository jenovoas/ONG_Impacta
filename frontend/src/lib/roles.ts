/**
 * Jerarquía explícita de roles de usuario, alineada con
 * backend/src/common/auth/roles.ts (PR #18 forja/impacta-seguridad-critica).
 *
 * SUPERADMIN (4) > ADMIN (3) > OPERATOR (2) > MEMBER (1) > VIEWER (0)
 */

export const USER_ROLES = [
  'SUPERADMIN',
  'ADMIN',
  'OPERATOR',
  'MEMBER',
  'VIEWER',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_RANK: Readonly<Record<UserRole, number>> = {
  SUPERADMIN: 4,
  ADMIN: 3,
  OPERATOR: 2,
  MEMBER: 1,
  VIEWER: 0,
};

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

/**
 * Reglas de asignación de rol del backend:
 * - SUPERADMIN puede asignar cualquier rol válido del catálogo.
 * - ADMIN solo puede asignar roles estrictamente inferiores a ADMIN
 *   (OPERATOR, MEMBER, VIEWER). Nunca ADMIN ni SUPERADMIN.
 * - Cualquier otro rol no puede asignar roles.
 */
export function canAssignRole(actorRole: unknown, targetRole: unknown): boolean {
  if (!isUserRole(actorRole) || !isUserRole(targetRole)) return false;
  if (actorRole === 'SUPERADMIN') return true;
  if (actorRole === 'ADMIN') {
    return ROLE_RANK[targetRole] < ROLE_RANK.ADMIN;
  }
  return false;
}

/**
 * Un actor solo puede gestionar usuarios de rango estrictamente inferior,
 * excepto SUPERADMIN que puede gestionar cualquier cuenta.
 */
export function canManageUser(actorRole: unknown, targetRole: unknown): boolean {
  if (!isUserRole(actorRole) || !isUserRole(targetRole)) return false;
  if (actorRole === 'SUPERADMIN') return true;
  return ROLE_RANK[targetRole] < ROLE_RANK[actorRole];
}

/**
 * Roles que el actor autenticado puede asignar al crear o editar un usuario.
 * Devuelve una lista vacía cuando el rol no permite gestionar cuentas.
 */
export function getAssignableRoles(actorRole: unknown): UserRole[] {
  return USER_ROLES.filter((role) => canAssignRole(actorRole, role));
}
