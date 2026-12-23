import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { buildCorsOptions } from '../src/common/security/cors';

describe('Preflight CORS con origen permitido, no permitido y sin origen (e2e)', () => {
  let app: INestApplication;
  const originalCorsOrigins = process.env.CORS_ORIGINS;
  const allowedOrigin = 'https://permitido.example';

  beforeAll(async () => {
    process.env.CORS_ORIGINS = allowedOrigin;

    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.enableCors(buildCorsOptions());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (originalCorsOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = originalCorsOrigins;
  });

  it('preflight con origen permitido responde 204 con ACAO y credenciales', async () => {
    const res = await request(app.getHttpServer())
      .options('/auth/login')
      .set('Origin', allowedOrigin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(allowedOrigin);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-allow-methods']).toContain('POST');
  });

  it('preflight con el origen de producción sigue permitido', async () => {
    const res = await request(app.getHttpServer())
      .options('/auth/login')
      .set('Origin', 'https://impacta.pinguinoseguro.cl')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(
      'https://impacta.pinguinoseguro.cl',
    );
  });

  it('preflight con origen no permitido no devuelve 500 ni cabeceras CORS', async () => {
    const res = await request(app.getHttpServer())
      .options('/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(res.status).not.toBe(500);
    expect(res.status).toBeLessThan(500);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(res.headers['access-control-allow-methods']).toBeUndefined();
    expect(res.text ?? '').not.toContain('Internal server error');
  });

  it('petición real con origen no permitido no se rompe y no recibe ACAO', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .set('Origin', 'https://evil.example')
      .send({
        email: 'nadie@example.cl',
        password: 'password123',
        orgSlug: 'inexistente',
      });

    expect(res.status).not.toBe(500);
    expect(res.status).toBe(401);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('preflight sin Origin responde 204 sin ACAO', async () => {
    const res = await request(app.getHttpServer())
      .options('/auth/login')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('petición sin Origin funciona normal y sin ACAO', async () => {
    const res = await request(app.getHttpServer()).post('/auth/login').send({
      email: 'nadie@example.cl',
      password: 'password123',
      orgSlug: 'inexistente',
    });

    expect(res.status).toBe(401);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
