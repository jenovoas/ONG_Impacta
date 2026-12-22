import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { resetDb } from './helpers/reset-db';

describe('Seguridad crítica 3: rate limit por IP real y métricas (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;

  const originalTrustProxy = process.env.TRUST_PROXY;
  const originalMetricsToken = process.env.METRICS_TOKEN;
  const originalMetricsIps = process.env.METRICS_ALLOWED_IPS;

  beforeAll(async () => {
    // Simula el peer nginx confiable solo para las pruebas de XFF.
    process.env.TRUST_PROXY = '127.0.0.1/32';
    delete process.env.METRICS_TOKEN;
    delete process.env.METRICS_ALLOWED_IPS;

    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();
    db = mod.get(DatabaseService);
    await resetDb(db);
  });

  afterAll(async () => {
    await app.close();
    if (originalTrustProxy === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = originalTrustProxy;
    if (originalMetricsToken === undefined) delete process.env.METRICS_TOKEN;
    else process.env.METRICS_TOKEN = originalMetricsToken;
    if (originalMetricsIps === undefined)
      delete process.env.METRICS_ALLOWED_IPS;
    else process.env.METRICS_ALLOWED_IPS = originalMetricsIps;
  });

  const badRegister = { email: 'no-es-email', password: 'x' };

  it('dos IPs distintas no comparten la cuota de registro (5/min por IP)', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/auth/register')
        .set('X-Forwarded-For', '203.0.113.10')
        .send(badRegister)
        .expect(400);
    }
    await request(app.getHttpServer())
      .post('/auth/register')
      .set('X-Forwarded-For', '203.0.113.10')
      .send(badRegister)
      .expect(429);

    await request(app.getHttpServer())
      .post('/auth/register')
      .set('X-Forwarded-For', '203.0.113.11')
      .send(badRegister)
      .expect(400);
  });

  it('un X-Forwarded-For spoofeado a la izquierda no evade el límite', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/auth/register')
        .set('X-Forwarded-For', `198.51.100.${i + 1}, 203.0.113.50`)
        .send(badRegister)
        .expect(400);
    }
    await request(app.getHttpServer())
      .post('/auth/register')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.50')
      .send(badRegister)
      .expect(429);
  });

  it('un peer no confiable usa la IP del socket e ignora X-Forwarded-For falsificado', async () => {
    const previous = process.env.TRUST_PROXY;
    delete process.env.TRUST_PROXY;
    try {
      for (let i = 0; i < 5; i++) {
        await request(app.getHttpServer())
          .post('/auth/register')
          .set('X-Forwarded-For', `198.51.100.${i + 1}`)
          .send(badRegister)
          .expect(400);
      }
      await request(app.getHttpServer())
        .post('/auth/register')
        .set('X-Forwarded-For', '198.51.100.99')
        .send(badRegister)
        .expect(429);
    } finally {
      process.env.TRUST_PROXY = previous;
    }
  });

  it('login mantiene límite estricto por IP real (10/min) sin compartir entre IPs', async () => {
    const invalidLogin = {
      email: 'nadie@example.cl',
      password: 'password123',
      orgSlug: 'inexistente',
    };
    for (let i = 0; i < 10; i++) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .set('X-Forwarded-For', '203.0.113.70')
        .send(invalidLogin)
        .expect(401);
    }
    await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', '203.0.113.70')
      .send(invalidLogin)
      .expect(429);

    await request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', '203.0.113.71')
      .send(invalidLogin)
      .expect(401);
  });

  describe('GET /metrics', () => {
    afterEach(() => {
      delete process.env.METRICS_TOKEN;
      delete process.env.METRICS_ALLOWED_IPS;
    });

    it('sin configuración responde 404 y /health sigue público', async () => {
      await request(app.getHttpServer()).get('/metrics').expect(404);
      const health = await request(app.getHttpServer())
        .get('/health')
        .expect(200);
      expect(health.body.status).toBe('ok');
    });

    it('protege con METRICS_TOKEN Bearer y no expone tenant', async () => {
      process.env.METRICS_TOKEN = 'metrics-e2e-token';

      await request(app.getHttpServer()).get('/metrics').expect(403);
      await request(app.getHttpServer())
        .get('/metrics')
        .set('Authorization', 'Bearer token-incorrecto')
        .expect(403);

      const res = await request(app.getHttpServer())
        .get('/metrics')
        .set('Authorization', 'Bearer metrics-e2e-token')
        .expect(200);
      expect(res.headers['content-type']).toContain('text/plain');
      expect(res.text).toContain('http_requests_total');
      expect(res.text).toContain('process_uptime_seconds');
      expect(res.text).not.toContain('tenant=');
      expect(res.text).not.toContain('impacta');
    });

    it('METRICS_ALLOWED_IPS no confía en X-Forwarded-For de un peer no confiable', async () => {
      const previousTrust = process.env.TRUST_PROXY;
      delete process.env.TRUST_PROXY;
      process.env.METRICS_ALLOWED_IPS = '203.0.113.0/24';
      try {
        await request(app.getHttpServer())
          .get('/metrics')
          .set('X-Forwarded-For', '203.0.113.5')
          .expect(403);
      } finally {
        process.env.TRUST_PROXY = previousTrust;
      }
    });

    it('permite por METRICS_ALLOWED_IPS interna y deniega fuera', async () => {
      process.env.METRICS_ALLOWED_IPS = '127.0.0.1/32,::1/128';
      const allowed = await request(app.getHttpServer())
        .get('/metrics')
        .expect(200);
      expect(allowed.text).toContain('http_requests_total');

      process.env.METRICS_ALLOWED_IPS = '10.0.0.0/8';
      await request(app.getHttpServer()).get('/metrics').expect(403);
    });
  });
});
