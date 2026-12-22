import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { applyTrustProxySetting } from '../security/trust-proxy';

/**
 * Garantiza que Express/NestJS tenga la configuración de `trust proxy`
 * derivada de TRUST_PROXY antes de que actúen guards como ThrottlerGuard,
 * también en apps de pruebas construidas desde AppModule sin main.ts.
 */
@Injectable()
export class TrustProxyMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    applyTrustProxySetting(
      req.app as unknown as {
        set?: (name: string, value: unknown) => void;
      },
    );
    next();
  }
}
