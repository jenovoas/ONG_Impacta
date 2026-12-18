import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metricsService: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const startNs = process.hrtime.bigint();

    const method: string = request?.method || 'GET';
    const routePath: string =
      request?.route?.path ||
      (typeof request?.path === 'string' ? request.path : '/');

    return next.handle().pipe(
      tap({
        next: () => {
          const durationSec =
            Number(process.hrtime.bigint() - startNs) / 1_000_000_000;
          const status = response?.statusCode ?? 200;
          this.metricsService.recordHttpRequest(
            method,
            routePath,
            status,
            durationSec,
          );
        },
        error: (err: any) => {
          const durationSec =
            Number(process.hrtime.bigint() - startNs) / 1_000_000_000;
          const status =
            typeof err?.getStatus === 'function'
              ? err.getStatus()
              : (err?.status ?? 500);
          this.metricsService.recordHttpRequest(
            method,
            routePath,
            status,
            durationSec,
          );
        },
      }),
    );
  }
}
