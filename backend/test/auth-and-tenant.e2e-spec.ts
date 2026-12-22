import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { resetDb } from './helpers/reset-db';

describe('Auth + Tenant isolation (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let orgAId: string;
  let orgBId: string;
  let tokenA: string;
  let tokenB: string;
  let tokenAdminA: string;
  let tokenMemberA: string;
  let superAdminAId: string;
  let memberIdA: string;
  let passwordHash: string;

  const login = async (email: string, orgSlug: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'pw123456', orgSlug })
      .expect(200);
    return res.body.access_token as string;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    db = mod.get(DatabaseService);
    await resetDb(db);

    passwordHash = await bcrypt.hash('pw123456', 10);
    const orgA = await db.organization.create({
      data: {
        name: 'OrgA',
        slug: 'org-a',
        plan: 'FREE',
        users: {
          create: [
            { email: 'a@a.cl', passwordHash, role: 'SUPERADMIN' },
            { email: 'admin@a.cl', passwordHash, role: 'ADMIN' },
            { email: 'operator@a.cl', passwordHash, role: 'OPERATOR' },
            { email: 'member@a.cl', passwordHash, role: 'MEMBER' },
            { email: 'viewer@a.cl', passwordHash, role: 'VIEWER' },
          ],
        },
      },
      include: { users: true },
    });
    orgAId = orgA.id;
    superAdminAId = orgA.users.find((u) => u.email === 'a@a.cl')!.id;

    const orgB = await db.organization.create({
      data: {
        name: 'OrgB',
        slug: 'org-b',
        plan: 'FREE',
        users: {
          create: { email: 'b@b.cl', passwordHash, role: 'SUPERADMIN' },
        },
      },
    });
    orgBId = orgB.id;

    tokenA = await login('a@a.cl', 'org-a');
    tokenB = await login('b@b.cl', 'org-b');
    tokenAdminA = await login('admin@a.cl', 'org-a');
    tokenMemberA = await login('member@a.cl', 'org-a');

    const mem = await request(app.getHttpServer())
      .post('/members')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        firstName: 'Juan',
        lastName: 'Perez',
        email: 'juan@a.cl',
        rut: '12.345.678-5',
        status: 'ACTIVE',
      });
    memberIdA = mem.body.id;
  });
  afterAll(async () => await app.close());

  it('login rechaza password inválido', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'a@a.cl', password: 'wrongpassword', orgSlug: 'org-a' })
      .expect(401);
  });

  it('login OK devuelve shape completo', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'a@a.cl', password: 'pw123456', orgSlug: 'org-a' })
      .expect(200);
    expect(res.body.access_token).toBeDefined();
    expect(res.body.refresh_token).toBeDefined();
    expect(res.body.user.organization.slug).toBe('org-a');
  });

  it('token de OrgB NO ve member de OrgA (404)', async () => {
    await request(app.getHttpServer())
      .get(`/members/${memberIdA}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
  });

  it('token de OrgA ve su propio member', async () => {
    const res = await request(app.getHttpServer())
      .get(`/members/${memberIdA}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(res.body.id).toBe(memberIdA);
  });

  it('GET /members sin token → 401', async () => {
    await request(app.getHttpServer()).get('/members').expect(401);
  });

  it('registro público está cerrado por defecto', async () => {
    const previous = process.env.ALLOW_PUBLIC_REGISTRATION;
    delete process.env.ALLOW_PUBLIC_REGISTRATION;
    try {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'publico@example.cl',
          password: 'password123',
          orgName: 'Public Org',
          orgSlug: 'public-org-cerrada',
        })
        .expect(403);
      expect(res.body.error).toBe('PUBLIC_REGISTRATION_DISABLED');
      expect(
        await db.organization.findUnique({
          where: { slug: 'public-org-cerrada' },
        }),
      ).toBeNull();
    } finally {
      if (previous === undefined) {
        delete process.env.ALLOW_PUBLIC_REGISTRATION;
      } else {
        process.env.ALLOW_PUBLIC_REGISTRATION = previous;
      }
    }
  });

  it('registro público habilitado nunca crea ADMIN ni SUPERADMIN y rechaza role en el cuerpo', async () => {
    const previous = process.env.ALLOW_PUBLIC_REGISTRATION;
    process.env.ALLOW_PUBLIC_REGISTRATION = 'true';
    try {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'publico@example.cl',
          password: 'password123',
          orgName: 'Public Org',
          orgSlug: 'public-org-hack',
          role: 'ADMIN',
        })
        .expect(400);

      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'publico@example.cl',
          password: 'password123',
          orgName: 'Public Org',
          orgSlug: 'public-org',
        })
        .expect(201);

      expect(res.body.user.role).toBe('MEMBER');
      const created = await db.user.findFirst({
        where: { email: 'publico@example.cl' },
      });
      expect(created?.role).toBe('MEMBER');
    } finally {
      if (previous === undefined) {
        delete process.env.ALLOW_PUBLIC_REGISTRATION;
      } else {
        process.env.ALLOW_PUBLIC_REGISTRATION = previous;
      }
    }
  });

  it('ADMIN no puede crear SUPERADMIN ni ADMIN vía POST /users', async () => {
    await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ email: 'escalate-super@a.cl', role: 'SUPERADMIN' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ email: 'escalate-admin@a.cl', role: 'ADMIN' })
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ email: 'operador-nuevo@a.cl', role: 'OPERATOR' })
      .expect(201);
    expect(created.body.role).toBe('OPERATOR');

    await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ email: 'member@a.cl', role: 'SUPERADMIN' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenMemberA}`)
      .send({ email: 'member-crea@a.cl', role: 'VIEWER' })
      .expect(403);
  });

  it('POST /users rechaza campos no declarados en el DTO (whitelist)', async () => {
    await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        email: 'extra-fields@a.cl',
        role: 'OPERATOR',
        organizationId: orgBId,
      })
      .expect(400);

    const missing = await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ email: 'extra-fields@a.cl', role: 'ROOT' })
      .expect(400);
    expect(missing.body.message).toBeDefined();
  });

  it('SUPERADMIN puede crear ADMIN pero ADMIN no escala roles vía PATCH /users/:id', async () => {
    const createdAdmin = await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ email: 'admin-nuevo@a.cl', role: 'ADMIN' })
      .expect(201);
    expect(createdAdmin.body.role).toBe('ADMIN');

    const target = await db.user.create({
      data: {
        organizationId: orgAId,
        email: 'objetivo-patch@a.cl',
        role: 'VIEWER',
      },
    });

    await request(app.getHttpServer())
      .patch(`/users/${target.id}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ role: 'SUPERADMIN' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/users/${target.id}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ role: 'ADMIN' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/users/${superAdminAId}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ role: 'VIEWER' })
      .expect(403);

    const promoted = await request(app.getHttpServer())
      .patch(`/users/${target.id}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ role: 'OPERATOR' })
      .expect(200);
    expect(promoted.body.role).toBe('OPERATOR');

    await request(app.getHttpServer())
      .patch(`/users/${target.id}`)
      .set('Authorization', `Bearer ${tokenMemberA}`)
      .send({ role: 'OPERATOR' })
      .expect(403);

    const bySuper = await request(app.getHttpServer())
      .patch(`/users/${target.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ role: 'ADMIN' })
      .expect(200);
    expect(bySuper.body.role).toBe('ADMIN');

    await request(app.getHttpServer())
      .patch(`/users/${target.id}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ role: 'OPERATOR' })
      .expect(403);
  });

  it('cabecera x-tenant-id no permite leer otra organización, ni siquiera a SUPERADMIN', async () => {
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${tokenB}`)
      .set('x-tenant-id', orgAId)
      .expect(403);

    await request(app.getHttpServer())
      .get('/members')
      .set('Authorization', `Bearer ${tokenB}`)
      .set('x-organization-id', orgAId)
      .expect(403);

    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .set('x-tenant-id', orgBId)
      .expect(403);

    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${tokenMemberA}`)
      .set('x-tenant-id', orgBId)
      .expect(403);
  });

  it('SUPERADMIN sin cabecera solo lista su propia organización y no puede escribir en otra', async () => {
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    const emails = (res.body as { email: string }[]).map((u) => u.email);
    expect(emails).toContain('b@b.cl');
    expect(emails).not.toContain('a@a.cl');
    expect(emails).not.toContain('member@a.cl');

    const targetA = await db.user.create({
      data: {
        organizationId: orgAId,
        email: 'cross-write-target@a.cl',
        role: 'VIEWER',
      },
    });
    await request(app.getHttpServer())
      .patch(`/users/${targetA.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ role: 'SUPERADMIN', isActive: false })
      .expect(404);
  });

  it('rechaza cabeceras dobles de tenant si una no coincide con el JWT', async () => {
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${tokenB}`)
      .set('x-tenant-id', orgBId)
      .set('x-organization-id', orgAId)
      .expect(403);
  });

  it('token previo de SUPERADMIN degradado a VIEWER no conserva privilegios', async () => {
    const user = await db.user.create({
      data: {
        organizationId: orgAId,
        email: 'degradado@a.cl',
        passwordHash,
        role: 'SUPERADMIN',
        isActive: true,
      },
    });
    const oldToken = await login('degradado@a.cl', 'org-a');

    await db.user.update({
      where: { id: user.id },
      data: { role: 'VIEWER' },
    });

    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${oldToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/users/${user.id}`)
      .set('Authorization', `Bearer ${oldToken}`)
      .send({ role: 'SUPERADMIN' })
      .expect(403);

    const persisted = await db.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(persisted.role).toBe('VIEWER');
  });

  it('token previo de usuario desactivado es rechazado con 401', async () => {
    const user = await db.user.create({
      data: {
        organizationId: orgAId,
        email: 'desactivado@a.cl',
        passwordHash,
        role: 'SUPERADMIN',
        isActive: true,
      },
    });
    const oldToken = await login('desactivado@a.cl', 'org-a');

    await db.user.update({
      where: { id: user.id },
      data: { isActive: false },
    });

    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${oldToken}`)
      .expect(401);

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${oldToken}`)
      .expect(401);
  });
});
