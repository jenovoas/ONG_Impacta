import { Injectable, NestMiddleware } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TenantRequest } from '../interfaces/tenant-request.interface';
import { tenantContextStorage } from '../utils/tenant-context';

@Injectable()
export class TenantMiddleware implements NestMiddleware {
  constructor(private jwtService: JwtService) {}

  use(req: TenantRequest, res: any, next: () => void) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const secret =
          process.env.JWT_SECRET ||
          'super-secret-key-123-change-me-in-production';
        const payload = this.jwtService.verify(token, { secret });
        if (payload && payload.orgId) {
          req.tenant = payload.orgId;
          return tenantContextStorage.run({ orgId: payload.orgId }, () =>
            next(),
          );
        }
      } catch {
        // Ignore verification errors in middleware; JwtAuthGuard handles 401
      }
    }
    next();
  }
}
