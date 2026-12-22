import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { matchesIpAllowlist } from '../../common/security/net-utils';
import { getClientIp } from '../../common/security/trust-proxy';
import {
  isMetricsTokenValid,
  METRICS_ALLOWED_IPS_ENV,
  METRICS_TOKEN_ENV,
} from './metrics-access';

@Injectable()
export class MetricsAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const expectedToken = process.env[METRICS_TOKEN_ENV]?.trim();
    const allowedIps = process.env[METRICS_ALLOWED_IPS_ENV]?.trim();

    // Cerrado por defecto: sin token ni allowlist, la ruta no existe (404).
    if (!expectedToken && !allowedIps) {
      throw new NotFoundException();
    }

    if (
      expectedToken &&
      isMetricsTokenValid(request?.headers?.authorization, expectedToken)
    ) {
      return true;
    }

    if (allowedIps) {
      const clientIp = getClientIp(request);
      if (matchesIpAllowlist(clientIp, allowedIps)) {
        return true;
      }
    }

    throw new ForbiddenException('Acceso a métricas denegado');
  }
}
