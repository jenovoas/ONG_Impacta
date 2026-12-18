import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ForbiddenException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tenantContextStorage } from '../utils/tenant-context';

@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const user = request?.user;

    if (!user?.orgId) {
      return next.handle();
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

    const effectiveOrgId =
      user.role === 'SUPERADMIN' && requestedOrgId
        ? requestedOrgId
        : user.orgId;

    request.tenant = effectiveOrgId;

    return new Observable((subscriber) => {
      return tenantContextStorage.run({ orgId: effectiveOrgId }, () => {
        const subscription = next.handle().subscribe({
          next: (value) => subscriber.next(value),
          error: (err) => subscriber.error(err),
          complete: () => subscriber.complete(),
        });
        return () => subscription.unsubscribe();
      });
    });
  }
}
