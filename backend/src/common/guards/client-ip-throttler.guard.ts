import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { getClientIp } from '../security/trust-proxy';

/**
 * El tracker del rate limit es la IP real del cliente calculada por Express
 * con `trust proxy` configurado explícitamente (TRUST_PROXY). No se lee
 * X-Forwarded-For de forma arbitraria: el proxy de borde lo sobrescribe con
 * $remote_addr y Express solo confía en los saltos/CIDR configurados.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return getClientIp(req) || 'unknown';
  }
}
