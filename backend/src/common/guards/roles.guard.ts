import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import { assertTenantHeaderMatchesOrg } from '../utils/tenant-header';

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

    // El tenant efectivo es el del JWT. Una cabecera que apunte a otra
    // organización se rechaza siempre, incluido el rol SUPERADMIN.
    assertTenantHeaderMatchesOrg(request.headers, user.orgId);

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
