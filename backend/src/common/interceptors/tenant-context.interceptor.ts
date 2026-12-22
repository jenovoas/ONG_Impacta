import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tenantContextStorage } from '../utils/tenant-context';
import { assertTenantHeaderMatchesOrg } from '../utils/tenant-header';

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

    // La organización sale exclusivamente del JWT. La cabecera x-tenant-id
    // no puede cambiar el tenant, ni siquiera para SUPERADMIN.
    assertTenantHeaderMatchesOrg(request.headers, user.orgId);

    const effectiveOrgId = user.orgId;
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
