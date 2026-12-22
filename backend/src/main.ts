import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureTrustProxy } from './common/security/trust-proxy';

const logger = new Logger('Bootstrap');

function validateRequiredEnv(): void {
  const isProd = process.env.NODE_ENV === 'production';

  // JWT_SECRET: en producción es OBLIGATORIO (no hay fallback).
  // En dev usamos el fallback hardcodeado para no romper tests locales.
  const jwtSecret = process.env.JWT_SECRET;
  if (
    isProd &&
    (!jwtSecret || jwtSecret === 'super-secret-key-123-change-me-in-production')
  ) {
    logger.error(
      'JWT_SECRET no configurado o usa el valor por omisión. Refuse to boot en producción. ' +
        'Set process.env.JWT_SECRET antes de iniciar.',
    );
    process.exit(1);
  }
  if (!jwtSecret) {
    logger.warn(
      'JWT_SECRET no está configurado; usando fallback hardcodeado (SOLO DEV). ' +
        'En producción esto aborta el boot.',
    );
  }

  // Database URL: ya lo valida Prisma al primer query, pero fallar acá es más útil.
  if (!process.env.DATABASE_URL && isProd) {
    logger.error('DATABASE_URL no configurado en producción. Refuse to boot.');
    process.exit(1);
  }
}

async function bootstrap(): Promise<void> {
  validateRequiredEnv();

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });
  app.useLogger(app.get(PinoLogger));
  // IP real del cliente detrás del proxy inverso (TRUST_PROXY, default 1 salto).
  configureTrustProxy(app);

  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance();
  if (typeof instance?.disable === 'function') {
    instance.disable('x-powered-by');
  }

  app.use((_req: any, res: any, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()',
    );
    next();
  });

  const isProd = process.env.NODE_ENV === 'production';
  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowedOrigins = new Set<string>([
    'https://impacta.pinguinoseguro.cl',
    ...configuredOrigins,
    ...(isProd
      ? []
      : [
          'http://localhost:5173',
          'http://localhost:3000',
          'http://127.0.0.1:8085',
        ]),
  ]);

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS origin not allowed: ${origin}`), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  logger.log(
    `Impacta+ backend listening on :${port} (NODE_ENV=${process.env.NODE_ENV ?? 'development'})`,
  );
}

void bootstrap();
