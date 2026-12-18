import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request?.user;
    if (!user) {
      return false;
    }

    const headerTenant =
      request.headers?.['x-tenant-id'] ??
      request.headers?.['x-organization-id'];
    const requestedOrgId = Array.isArray(headerTenant)
      ? headerTenant[0]
      : headerTenant;

    if (
      requestedOrgId &&
      requestedOrgId !== user.orgId &&
      user.role !== 'SUPERADMIN'
    ) {
      throw new ForbiddenException('Acceso cross-tenant denegado');
    }

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }
    if (user.role === 'SUPERADMIN') {
      return true;
    }
    return requiredRoles.includes(user.role);
  }
}
