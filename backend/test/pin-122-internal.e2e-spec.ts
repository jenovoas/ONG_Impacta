import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { resetDb } from './helpers/reset-db';
import { signDonationsWebhook } from '../src/modules/donations/webhook-signature';

describe('PIN-122 backend interno y pruebas P1 (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let orgAId: string;
  let orgBId: string;
  let adminAId: string;
  let adminAEmail: string;
  let adminA: { access_token: string; refresh_token: string };
  let adminB: { access_token: string };
  let memberUser1: { access_token: string; refresh_token: string };
  let memberUser2: { access_token: string };
  let memberA1Id: string;
  let memberA2Id: string;
  let memberB1Id: string;
  let campaignAId: string;
  let campaignBId: string;
  let p2pPageAId: string;
  let p2pPageBId: string;
  let publicationId: string;
  let donationA1Id: string;
  let subscriptionAId: string;
  let resetTargetId: string;

  const previousSecret = process.env.DONATIONS_WEBHOOK_SECRET;
  const previousTrust = process.env.TRUST_PROXY;
  const webhookSecret = 'e2e-pin122-webhook-secret';
  let ipCounter = 0;

  const nextIp = () => {
    ipCounter += 1;
    const second = (Math.floor(ipCounter / 65536) % 200) + 1;
    const third = Math.floor(ipCounter / 256) % 256;
    const fourth = (ipCounter % 254) + 1;
    return `198.18.${second}.${third}.${fourth}`;
  };

  const api = () => {
    const server = app.getHttpServer();
    return {
      get: (url: string) =>
        request(server).get(url).set('X-Forwarded-For', nextIp()),
      post: (url: string) =>
        request(server).post(url).set('X-Forwarded-For', nextIp()),
      patch: (url: string) =>
        request(server).patch(url).set('X-Forwarded-For', nextIp()),
    };
  };

  const login = async (email: string, orgSlug: string) => {
    const res = await api()
      .post('/auth/login')
      .send({ email, password: 'pw123456', orgSlug })
      .expect(200);
    return res.body as { access_token: string; refresh_token: string };
  };

  const signCallback = (params: {
    payload: Record<string, unknown>;
    eventId?: string;
    timestamp?: number;
  }) => {
    const timestamp = String(params.timestamp ?? Math.floor(Date.now() / 1000));
    const eventId =
      params.eventId ??
      `evt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const rawBody = JSON.stringify(params.payload);
    const signature = signDonationsWebhook(
      webhookSecret,
      timestamp,
      eventId,
      Buffer.from(rawBody, 'utf8'),
    );
    return () =>
      api()
        .post('/donations/callback')
        .set('Content-Type', 'application/json')
        .set('x-webhook-signature', `sha256=${signature}`)
        .set('x-webhook-timestamp', timestamp)
        .set('x-webhook-event-id', eventId)
        .send(rawBody);
  };

  beforeAll(async () => {
    process.env.DONATIONS_WEBHOOK_SECRET = webhookSecret;
    process.env.TRUST_PROXY = '127.0.0.1/32';

    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication({ rawBody: true });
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

    const passwordHash = await bcrypt.hash('pw123456', 10);
    adminAEmail = 'admin@orga.cl';
    const orgA = await db.organization.create({
      data: {
        name: 'Organización A',
        slug: 'org-a-pin122',
        plan: 'FREE',
        users: {
          create: [
            {
              email: adminAEmail,
              passwordHash,
              role: 'ADMIN',
              isActive: true,
            },
            {
              email: 'socio1@orga.cl',
              passwordHash,
              role: 'MEMBER',
              isActive: true,
            },
            {
              email: 'socio2@orga.cl',
              passwordHash,
              role: 'MEMBER',
              isActive: true,
            },
          ],
        },
      },
      include: { users: true },
    });
    orgAId = orgA.id;
    adminAId = orgA.users.find((u) => u.email === adminAEmail)!.id;

    const orgB = await db.organization.create({
      data: {
        name: 'Organización B',
        slug: 'org-b-pin122',
        plan: 'FREE',
        users: {
          create: {
            email: 'admin@orgb.cl',
            passwordHash,
            role: 'ADMIN',
            isActive: true,
          },
        },
      },
    });
    orgBId = orgB.id;

    adminA = await login(adminAEmail, 'org-a-pin122');
    adminB = await login('admin@orgb.cl', 'org-b-pin122');
    memberUser1 = await login('socio1@orga.cl', 'org-a-pin122');
    memberUser2 = await login('socio2@orga.cl', 'org-a-pin122');

    const memberA1 = await db.member.create({
      data: {
        organizationId: orgAId,
        firstName: 'Sofía',
        lastName: 'Uno',
        email: 'socio1@orga.cl',
        status: 'ACTIVE',
      },
    });
    memberA1Id = memberA1.id;
    const memberA2 = await db.member.create({
      data: {
        organizationId: orgAId,
        firstName: 'Tomás',
        lastName: 'Dos',
        email: 'socio2@orga.cl',
        status: 'ACTIVE',
      },
    });
    memberA2Id = memberA2.id;
    const memberB1 = await db.member.create({
      data: {
        organizationId: orgBId,
        firstName: 'Bruno',
        lastName: 'Otro',
        email: 'socio1@orgb.cl',
        status: 'ACTIVE',
      },
    });
    memberB1Id = memberB1.id;

    const campaignA = await db.campaign.create({
      data: {
        organizationId: orgAId,
        name: 'Campaña A',
        goalAmount: 200000,
      },
    });
    campaignAId = campaignA.id;
    const campaignB = await db.campaign.create({
      data: {
        organizationId: orgBId,
        name: 'Campaña B',
        goalAmount: 100000,
      },
    });
    campaignBId = campaignB.id;

    const pageA = await api()
      .post(`/campaigns/${campaignAId}/p2p`)
      .set('Authorization', `Bearer ${adminA.access_token}`)
      .send({ title: 'Página A', memberId: memberA1Id, personalGoal: 50000 })
      .expect(201);
    p2pPageAId = pageA.body.id;

    const pageB = await api()
      .post(`/campaigns/${campaignBId}/p2p`)
      .set('Authorization', `Bearer ${adminB.access_token}`)
      .send({ title: 'Página B', memberId: memberB1Id, personalGoal: 50000 })
      .expect(201);
    p2pPageBId = pageB.body.id;

    const subscriptionA = await db.recurringSubscription.create({
      data: {
        organizationId: orgAId,
        memberId: memberA1Id,
        campaignId: campaignAId,
        frequency: 'MONTHLY',
        amount: 12000,
        nextChargeAt: new Date('2027-01-15T00:00:00.000Z'),
        status: 'ACTIVE',
        captureId: 'sub-cap-a-1',
      },
    });
    subscriptionAId = subscriptionA.id;

    const donationA1 = await db.donation.create({
      data: {
        organizationId: orgAId,
        memberId: memberA1Id,
        campaignId: campaignAId,
        amount: 25000,
        status: 'SUCCEEDED',
        captureId: 'cap-a-1',
        gatewayRef: 'gw-a-1',
        recurringStatus: 'ACTIVE',
        sourceType: 'SUBSCRIPTION',
        subscriptionId: subscriptionAId,
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      },
    });
    donationA1Id = donationA1.id;

    await db.donation.create({
      data: {
        organizationId: orgAId,
        memberId: memberA1Id,
        campaignId: campaignAId,
        amount: 5000,
        status: 'PENDING',
        gatewayRef: 'gw-a-2',
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
      },
    });
    await db.donation.create({
      data: {
        organizationId: orgAId,
        memberId: memberA2Id,
        campaignId: campaignAId,
        amount: 18000,
        status: 'SUCCEEDED',
        gatewayRef: 'gw-a-3',
        createdAt: new Date('2026-12-05T10:00:00.000Z'),
      },
    });
    await db.donation.create({
      data: {
        organizationId: orgAId,
        memberId: null,
        campaignId: campaignAId,
        amount: 3000,
        status: 'SUCCEEDED',
        gatewayRef: 'gw-a-anon',
        createdAt: new Date('2026-12-02T10:00:00.000Z'),
      },
    });
    await db.donation.create({
      data: {
        organizationId: orgBId,
        memberId: memberB1Id,
        campaignId: campaignBId,
        amount: 99000,
        status: 'SUCCEEDED',
        gatewayRef: 'gw-b-1',
        createdAt: new Date('2026-12-03T10:00:00.000Z'),
      },
    });
  });

  afterAll(async () => {
    await app.close();
    if (previousSecret === undefined) {
      delete process.env.DONATIONS_WEBHOOK_SECRET;
    } else {
      process.env.DONATIONS_WEBHOOK_SECRET = previousSecret;
    }
    if (previousTrust === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = previousTrust;
    }
  });

  describe('1. Publicaciones', () => {
    it('restringe escritura a ADMIN/SUPERADMIN y valida whitelist', async () => {
      await api()
        .post('/publications')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({ title: 'No permitido' })
        .expect(403);

      await api()
        .post('/publications')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({
          title: 'Con tenant inyectado',
          organizationId: orgBId,
        })
        .expect(400);
    });

    it('crea, lista con filtro/paginación, actualiza y aísla por tenant', async () => {
      const created = await api()
        .post('/publications')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({
          title: 'Primera publicación',
          summary: 'Resumen breve',
          content: 'Contenido completo',
          coverImageUrl: 'https://cdn.example/cover.png',
        })
        .expect(201);
      publicationId = created.body.id;
      expect(created.body).toMatchObject({
        organizationId: orgAId,
        title: 'Primera publicación',
        slug: 'primera-publicacion',
        summary: 'Resumen breve',
        content: 'Contenido completo',
        coverImageUrl: 'https://cdn.example/cover.png',
        status: 'DRAFT',
        authorId: adminAId,
        authorEmail: adminAEmail,
        publishedAt: null,
      });
      expect(created.body.createdAt).toBeDefined();
      expect(created.body.updatedAt).toBeDefined();

      const published = await api()
        .post('/publications')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({
          title: 'Publicada',
          status: 'PUBLISHED',
        })
        .expect(201);
      expect(published.body.publishedAt).not.toBeNull();

      const list = await api()
        .get('/publications?status=PUBLISHED&page=1&pageSize=1')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0].id).toBe(published.body.id);
      expect(list.body.meta).toEqual({
        total: 1,
        page: 1,
        pageSize: 1,
        totalPages: 1,
      });

      await api()
        .get(`/publications/${publicationId}`)
        .set('Authorization', `Bearer ${adminB.access_token}`)
        .expect(404);

      await api()
        .patch(`/publications/${publicationId}`)
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({ title: 'No autorizado' })
        .expect(403);

      const patched = await api()
        .patch(`/publications/${publicationId}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ title: 'Primera publicación actualizada', status: 'ARCHIVED' })
        .expect(200);
      expect(patched.body.title).toBe('Primera publicación actualizada');
      expect(patched.body.status).toBe('ARCHIVED');
    });
  });

  describe('2. P2P', () => {
    it('lista páginas por campaña y consolidadas aislando por tenant', async () => {
      const byCampaign = await api()
        .get(`/campaigns/${campaignAId}/p2p`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      expect(byCampaign.body.map((p: any) => p.id)).toEqual([p2pPageAId]);

      await api()
        .get(`/campaigns/${campaignAId}/p2p`)
        .set('Authorization', `Bearer ${adminB.access_token}`)
        .expect(404);

      const allA = await api()
        .get('/p2p-pages')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      const idsA = allA.body.map((p: any) => p.id);
      expect(idsA).toContain(p2pPageAId);
      expect(idsA).not.toContain(p2pPageBId);

      const allB = await api()
        .get('/p2p-pages')
        .set('Authorization', `Bearer ${adminB.access_token}`)
        .expect(200);
      const idsB = allB.body.map((p: any) => p.id);
      expect(idsB).toContain(p2pPageBId);
      expect(idsB).not.toContain(p2pPageAId);

      await api()
        .get(`/campaigns/${campaignAId}/p2p/${p2pPageAId}`)
        .set('Authorization', `Bearer ${adminB.access_token}`)
        .expect(404);
    });
  });

  describe('3. Donantes', () => {
    it('devuelve resumen consolidado por miembro y aísla por organización', async () => {
      const res = await api()
        .get('/donors')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      expect(res.body).toHaveLength(3);
      const first = res.body.find((d: any) => d.memberId === memberA1Id);
      expect(first).toMatchObject({
        memberId: memberA1Id,
        name: 'Sofía Uno',
        email: 'socio1@orga.cl',
        registeredCount: 2,
        succeededCount: 1,
        totalSucceeded: 25000,
        recurringCount: 1,
      });
      expect(first.lastDonationAt).toBe('2026-12-10T10:00:00.000Z');
      const second = res.body.find((d: any) => d.memberId === memberA2Id);
      expect(second.totalSucceeded).toBe(18000);
      expect(
        res.body.find((d: any) => d.memberId === memberB1Id),
      ).toBeUndefined();

      const membersSummary = await api()
        .get('/members/summary')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      expect(membersSummary.body).toEqual(res.body);

      await api()
        .get('/donors')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .expect(403);

      const resB = await api()
        .get('/donors')
        .set('Authorization', `Bearer ${adminB.access_token}`)
        .expect(200);
      expect(resB.body.map((d: any) => d.memberId)).toEqual([memberB1Id]);
    });
  });

  describe('4. Usuarios', () => {
    it('POST /users valida DTO, hashea bcrypt, rechaza duplicado con 409 y respeta jerarquía', async () => {
      await api()
        .post('/users')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ email: 'nuevo@orga.cl', password: 'corta', role: 'OPERATOR' })
        .expect(400);

      await api()
        .post('/users')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({
          email: 'escalada@orga.cl',
          password: 'secreto123',
          role: 'SUPERADMIN',
        })
        .expect(403);

      const created = await api()
        .post('/users')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({
          email: 'nuevo@orga.cl',
          password: 'secreto123',
          role: 'OPERATOR',
        })
        .expect(201);
      resetTargetId = created.body.id;
      expect(created.body).toMatchObject({
        email: 'nuevo@orga.cl',
        role: 'OPERATOR',
        isActive: true,
      });
      expect(created.body.passwordHash).toBeUndefined();

      const stored = await db.user.findUniqueOrThrow({
        where: { id: resetTargetId },
      });
      expect(stored.passwordHash).toBeDefined();
      expect(stored.passwordHash).not.toBe('secreto123');
      expect(await bcrypt.compare('secreto123', stored.passwordHash!)).toBe(
        true,
      );

      await api()
        .post('/users')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({
          email: 'nuevo@orga.cl',
          password: 'secreto123',
          role: 'VIEWER',
        })
        .expect(409);

      const loginCreated = await api()
        .post('/auth/login')
        .send({
          email: 'nuevo@orga.cl',
          password: 'secreto123',
          orgSlug: 'org-a-pin122',
        })
        .expect(200);
      expect(loginCreated.body.access_token).toBeDefined();
    });

    it('PATCH /users/:id permite isActive sin escalada y reset-password revoca sesiones', async () => {
      const loginTarget = (
        await api()
          .post('/auth/login')
          .send({
            email: 'nuevo@orga.cl',
            password: 'secreto123',
            orgSlug: 'org-a-pin122',
          })
          .expect(200)
      ).body as { refresh_token: string };

      await api()
        .post(`/users/${resetTargetId}/reset-password`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ password: '123' })
        .expect(400);

      await api()
        .post(`/users/${resetTargetId}/reset-password`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ password: 'nuevaClave123' })
        .expect(200);

      await api()
        .post('/auth/login')
        .send({
          email: 'nuevo@orga.cl',
          password: 'secreto123',
          orgSlug: 'org-a-pin122',
        })
        .expect(401);
      await api()
        .post('/auth/login')
        .send({
          email: 'nuevo@orga.cl',
          password: 'nuevaClave123',
          orgSlug: 'org-a-pin122',
        })
        .expect(200);
      await api()
        .post('/auth/refresh')
        .send({ refreshToken: loginTarget.refresh_token })
        .expect(401);

      await api()
        .post(`/users/${resetTargetId}/reset-password`)
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({ password: 'otraClave123' })
        .expect(403);

      const adminTarget = await db.user.create({
        data: {
          organizationId: orgAId,
          email: 'otro-admin@orga.cl',
          passwordHash: await bcrypt.hash('pw123456', 10),
          role: 'ADMIN',
        },
      });
      await api()
        .post(`/users/${adminTarget.id}/reset-password`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ password: 'otraClave123' })
        .expect(403);

      await api()
        .patch(`/users/${resetTargetId}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ isActive: false })
        .expect(200);
      const deactivated = await db.user.findUniqueOrThrow({
        where: { id: resetTargetId },
      });
      expect(deactivated.isActive).toBe(false);
      await api()
        .post('/auth/login')
        .send({
          email: 'nuevo@orga.cl',
          password: 'nuevaClave123',
          orgSlug: 'org-a-pin122',
        })
        .expect(401);

      await api()
        .patch(`/users/${resetTargetId}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ role: 'SUPERADMIN' })
        .expect(403);
      await api()
        .patch(`/users/${resetTargetId}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ isActive: true, role: 'VIEWER' })
        .expect(200);
    });
  });

  describe('5. Recibos, recurrencias y suscripciones para ADMIN sin Member', () => {
    it('ADMIN sin fila Member descarga recibos por id y captureId; un socio no ve recibos ajenos', async () => {
      const receiptByDonation = await api()
        .get(`/donations/${donationA1Id}/receipt`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      expect(receiptByDonation.headers['content-type']).toContain(
        'application/pdf',
      );
      expect(Buffer.isBuffer(receiptByDonation.body)).toBe(true);
      expect(receiptByDonation.body.subarray(0, 4).toString()).toBe('%PDF');

      const receiptByCapture = await api()
        .get('/receipts/cap-a-1')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      expect(receiptByCapture.headers['content-type']).toContain(
        'application/pdf',
      );

      const ownerReceipt = await api()
        .get(`/donations/${donationA1Id}/receipt`)
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .expect(200);
      expect(ownerReceipt.headers['content-type']).toContain('application/pdf');

      await api()
        .get(`/donations/${donationA1Id}/receipt`)
        .set('Authorization', `Bearer ${memberUser2.access_token}`)
        .expect(404);
      await api()
        .get('/receipts/cap-a-1')
        .set('Authorization', `Bearer ${memberUser2.access_token}`)
        .expect(404);
      await api()
        .get(`/donations/${donationA1Id}/receipt`)
        .set('Authorization', `Bearer ${adminB.access_token}`)
        .expect(404);
    });

    it('ADMIN sin Member actualiza recurrencias y lista suscripciones consolidadas', async () => {
      const paused = await api()
        .patch(`/donations/recurring/${donationA1Id}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(200);
      expect(paused.body.recurringStatus).toBe('PAUSED');
      const subscription = await db.recurringSubscription.findUniqueOrThrow({
        where: { id: subscriptionAId },
      });
      expect(subscription.status).toBe('PAUSED');

      await api()
        .patch(`/donations/recurring/${donationA1Id}`)
        .set('Authorization', `Bearer ${memberUser2.access_token}`)
        .send({ status: 'CANCELLED' })
        .expect(404);
      const owned = await api()
        .patch(`/donations/recurring/${donationA1Id}`)
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({ status: 'ACTIVE' })
        .expect(200);
      expect(owned.body.recurringStatus).toBe('ACTIVE');

      const list = await api()
        .get('/subscriptions')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .expect(200);
      expect(list.body).toHaveLength(1);
      expect(list.body[0]).toMatchObject({
        id: subscriptionAId,
        memberId: memberA1Id,
        frequency: 'MONTHLY',
        amount: 12000,
        status: 'ACTIVE',
        donationsCount: 1,
        succeededCount: 1,
        totalSucceeded: 25000,
      });
      expect(list.body[0].member.email).toBe('socio1@orga.cl');

      await api()
        .get('/subscriptions')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .expect(403);
      const listB = await api()
        .get('/subscriptions')
        .set('Authorization', `Bearer ${adminB.access_token}`)
        .expect(200);
      expect(listB.body).toEqual([]);
    });
  });

  describe('6. Campañas', () => {
    it('actualiza endDate y completeCampaign responde Campaign normalizado', async () => {
      const endDate = '2027-01-31T23:59:59.000Z';
      const patched = await api()
        .patch(`/campaigns/${campaignAId}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ endDate })
        .expect(200);
      expect(new Date(patched.body.endDate).toISOString()).toBe(endDate);

      const completed = await api()
        .patch(`/campaigns/${campaignAId}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ status: 'COMPLETED' })
        .expect(200);
      expect(Array.isArray(completed.body)).toBe(false);
      expect(completed.body).toMatchObject({
        id: campaignAId,
        organizationId: orgAId,
        status: 'COMPLETED',
      });
      const page = await db.campaignP2PPage.findUniqueOrThrow({
        where: { id: p2pPageAId },
      });
      expect(page.status).toBe('COMPLETED');
    });
  });

  describe('7. Autoservicio de suscripciones en /portal', () => {
    it('crea, lista y actualiza solo suscripciones propias sin cobro real', async () => {
      const campaignC = await db.campaign.create({
        data: {
          organizationId: orgAId,
          name: 'Campaña Portal',
          goalAmount: 100000,
        },
      });

      await api()
        .post('/portal/subscriptions')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({ frequency: 'SEMANAL', amount: 5000 })
        .expect(400);

      await api()
        .post('/portal/subscriptions')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({
          frequency: 'MONTHLY',
          amount: 5000,
          campaignId: campaignBId,
        })
        .expect(404);

      const created = await api()
        .post('/portal/subscriptions')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({
          frequency: 'QUARTERLY',
          amount: 15000,
          campaignId: campaignC.id,
        })
        .expect(201);
      expect(created.body).toMatchObject({
        organizationId: orgAId,
        memberId: memberA1Id,
        campaignId: campaignC.id,
        frequency: 'QUARTERLY',
        amount: 15000,
        status: 'ACTIVE',
        captureId: null,
      });
      expect(new Date(created.body.nextChargeAt).getTime()).toBeGreaterThan(
        Date.now(),
      );

      const beforeCount = await db.donation.count({
        where: { subscriptionId: created.body.id },
      });
      expect(beforeCount).toBe(0);

      const mine = await api()
        .get('/portal/subscriptions')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .expect(200);
      expect(mine.body.map((s: any) => s.id)).toContain(created.body.id);

      const other = await api()
        .get('/portal/subscriptions')
        .set('Authorization', `Bearer ${memberUser2.access_token}`)
        .expect(200);
      expect(other.body.map((s: any) => s.id)).not.toContain(created.body.id);

      await api()
        .patch(`/portal/subscriptions/${created.body.id}`)
        .set('Authorization', `Bearer ${memberUser2.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(404);

      const updated = await api()
        .patch(`/portal/subscriptions/${created.body.id}`)
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .send({ status: 'PAUSED', frequency: 'ANNUAL' })
        .expect(200);
      expect(updated.body.status).toBe('PAUSED');
      expect(updated.body.frequency).toBe('ANNUAL');

      await api()
        .post('/portal/subscriptions')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ frequency: 'MONTHLY', amount: 5000 })
        .expect(404);

      const ownDonations = await api()
        .get('/portal/donations')
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .expect(200);
      expect(ownDonations.body.map((d: any) => d.id)).toContain(donationA1Id);
      await api()
        .get(`/portal/donations/${donationA1Id}/receipt`)
        .set('Authorization', `Bearer ${memberUser1.access_token}`)
        .expect(200);
      await api()
        .get(`/portal/donations/${donationA1Id}/receipt`)
        .set('Authorization', `Bearer ${memberUser2.access_token}`)
        .expect(404);
    });
  });

  describe('8. Callbacks: reentrancia e idempotencia', () => {
    it('dos callbacks concurrentes con el mismo eventId no duplican el monto', async () => {
      const campaignCb = await db.campaign.create({
        data: {
          organizationId: orgAId,
          name: 'Campaña Callback',
          goalAmount: 100000,
        },
      });
      const donation = await api()
        .post('/donations')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({
          amount: 7000,
          memberId: memberA1Id,
          campaignId: campaignCb.id,
        })
        .expect(201);

      const payload = {
        gatewayRef: donation.body.gatewayRef,
        status: 'SUCCEEDED',
        organizationId: orgAId,
      };
      const eventId = `evt-concurrent-${Date.now()}`;
      const send1 = signCallback({ payload, eventId });
      const send2 = signCallback({ payload, eventId });

      const [res1, res2] = await Promise.all([send1(), send2()]);
      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const stored = await db.donation.findUniqueOrThrow({
        where: { id: donation.body.id },
      });
      expect(stored.status).toBe('SUCCEEDED');
      const campaign = await db.campaign.findUniqueOrThrow({
        where: { id: campaignCb.id },
      });
      expect(Number(campaign.currentAmount)).toBe(7000);

      // Un evento nuevo sobre una donación ya final no vuelve a incrementar.
      const late = await signCallback({
        payload,
        eventId: `evt-late-${Date.now()}`,
      })();
      expect(late.status).toBe(201);
      expect(late.body.status).toBe('SUCCEEDED');
      const campaignAfter = await db.campaign.findUniqueOrThrow({
        where: { id: campaignCb.id },
      });
      expect(Number(campaignAfter.currentAmount)).toBe(7000);
    });
  });

  describe('9. Recurrencias y suscripciones: sincronización y concurrencia', () => {
    const createSubscriptionWithTwoDonations = async (label: string) => {
      const subscription = await db.recurringSubscription.create({
        data: {
          organizationId: orgAId,
          memberId: memberA1Id,
          campaignId: campaignAId,
          frequency: 'MONTHLY',
          amount: 4000,
          nextChargeAt: new Date('2027-02-01T00:00:00.000Z'),
          status: 'ACTIVE',
        },
      });
      const suffix = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const donation1 = await db.donation.create({
        data: {
          organizationId: orgAId,
          memberId: memberA1Id,
          campaignId: campaignAId,
          subscriptionId: subscription.id,
          amount: 3000,
          status: 'SUCCEEDED',
          recurringStatus: 'ACTIVE',
          gatewayRef: `gw-${suffix}-1`,
        },
      });
      const donation2 = await db.donation.create({
        data: {
          organizationId: orgAId,
          memberId: memberA1Id,
          campaignId: campaignAId,
          subscriptionId: subscription.id,
          amount: 4000,
          status: 'SUCCEEDED',
          recurringStatus: 'ACTIVE',
          gatewayRef: `gw-${suffix}-2`,
        },
      });
      return { subscription, donation1, donation2 };
    };

    const expectConsistentStatus = async (subscriptionId: string) => {
      const subscription = await db.recurringSubscription.findUniqueOrThrow({
        where: { id: subscriptionId },
      });
      const donations = await db.donation.findMany({
        where: { subscriptionId },
        select: { recurringStatus: true },
      });
      expect(['PAUSED', 'CANCELLED']).toContain(subscription.status);
      expect(donations).toHaveLength(2);
      for (const donation of donations) {
        expect(donation.recurringStatus).toBe(subscription.status);
      }
    };

    it('/donations/recurring/:id sincroniza todas las donaciones de la suscripción y tolera PATCH concurrentes', async () => {
      const { subscription, donation1 } =
        await createSubscriptionWithTwoDonations('legacy');

      const paused = await api()
        .patch(`/donations/recurring/${donation1.id}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(200);
      expect(paused.body.recurringStatus).toBe('PAUSED');

      const afterSingle = await db.donation.findMany({
        where: { subscriptionId: subscription.id },
      });
      expect(afterSingle).toHaveLength(2);
      expect(
        afterSingle.every((donation) => donation.recurringStatus === 'PAUSED'),
      ).toBe(true);

      const [res1, res2] = await Promise.all([
        api()
          .patch(`/donations/recurring/${donation1.id}`)
          .set('Authorization', `Bearer ${adminA.access_token}`)
          .send({ status: 'PAUSED' }),
        api()
          .patch(`/donations/recurring/${donation1.id}`)
          .set('Authorization', `Bearer ${adminA.access_token}`)
          .send({ status: 'CANCELLED' }),
      ]);
      expect([res1.status, res2.status]).toEqual([200, 200]);
      await expectConsistentStatus(subscription.id);
    });

    it('/portal/subscriptions/:id mantiene suscripción y donaciones consistentes bajo PATCH concurrentes', async () => {
      const { subscription } =
        await createSubscriptionWithTwoDonations('portal');

      const [res1, res2] = await Promise.all([
        api()
          .patch(`/portal/subscriptions/${subscription.id}`)
          .set('Authorization', `Bearer ${memberUser1.access_token}`)
          .send({ status: 'PAUSED' }),
        api()
          .patch(`/portal/subscriptions/${subscription.id}`)
          .set('Authorization', `Bearer ${memberUser1.access_token}`)
          .send({ status: 'CANCELLED' }),
      ]);
      expect([res1.status, res2.status]).toEqual([200, 200]);
      await expectConsistentStatus(subscription.id);
    });
  });
});
