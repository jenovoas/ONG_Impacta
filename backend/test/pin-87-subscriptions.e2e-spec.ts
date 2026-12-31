import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { resetDb } from './helpers/reset-db';

describe('PIN-87 suscripciones del donante (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let orgAId: string;
  let orgBId: string;
  let memberA1Id: string;
  let memberA2Id: string;
  let memberBId: string;
  let campaignAId: string;
  let campaignBId: string;
  let sub1Id: string;
  let sub2Id: string;
  let subBId: string;
  let donation1Id: string;
  let donation3Id: string;
  let adminA: { access_token: string };
  let socio1: { access_token: string };
  let socio2: { access_token: string };
  let adminB: { access_token: string };
  let socioB: { access_token: string };

  const previousTrust = process.env.TRUST_PROXY;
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

  const auth = (url: string, token: string) =>
    request(app.getHttpServer())
      .get(url)
      .set('X-Forwarded-For', nextIp())
      .set('Authorization', `Bearer ${token}`);

  const login = async (email: string, orgSlug: string) => {
    const res = await api()
      .post('/auth/login')
      .send({ email, password: 'pw123456', orgSlug })
      .expect(200);
    return res.body as { access_token: string; refresh_token: string };
  };

  beforeAll(async () => {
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
    const orgA = await db.organization.create({
      data: {
        name: 'Organización A',
        slug: 'org-a-pin87',
        plan: 'FREE',
        users: {
          create: [
            {
              email: 'admin-a@orga-pin87.cl',
              passwordHash,
              role: 'ADMIN',
              isActive: true,
            },
            {
              email: 'socio1@orga-pin87.cl',
              passwordHash,
              role: 'MEMBER',
              isActive: true,
            },
            {
              email: 'socio2@orga-pin87.cl',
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

    const orgB = await db.organization.create({
      data: {
        name: 'Organización B',
        slug: 'org-b-pin87',
        plan: 'FREE',
        users: {
          create: [
            {
              email: 'admin-b@orgb-pin87.cl',
              passwordHash,
              role: 'ADMIN',
              isActive: true,
            },
            {
              email: 'socio-b@orgb-pin87.cl',
              passwordHash,
              role: 'MEMBER',
              isActive: true,
            },
          ],
        },
      },
    });
    orgBId = orgB.id;

    const memberA1 = await db.member.create({
      data: {
        organizationId: orgAId,
        firstName: 'Sofía',
        lastName: 'Uno',
        email: 'socio1@orga-pin87.cl',
        status: 'ACTIVE',
      },
    });
    memberA1Id = memberA1.id;
    const memberA2 = await db.member.create({
      data: {
        organizationId: orgAId,
        firstName: 'Camila',
        lastName: 'Dos',
        email: 'socio2@orga-pin87.cl',
        status: 'ACTIVE',
      },
    });
    memberA2Id = memberA2.id;
    const memberB = await db.member.create({
      data: {
        organizationId: orgBId,
        firstName: 'Bruno',
        lastName: 'Otro',
        email: 'socio-b@orgb-pin87.cl',
        status: 'ACTIVE',
      },
    });
    memberBId = memberB.id;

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

    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    const sub1 = await db.recurringSubscription.create({
      data: {
        organizationId: orgAId,
        memberId: memberA1Id,
        campaignId: campaignAId,
        frequency: 'MONTHLY',
        amount: 10000,
        nextChargeAt: nextMonth,
        status: 'ACTIVE',
        captureId: 'cap-pin87-sub1',
      },
    });
    sub1Id = sub1.id;
    const sub2 = await db.recurringSubscription.create({
      data: {
        organizationId: orgAId,
        memberId: memberA2Id,
        frequency: 'ANNUAL',
        amount: 50000,
        nextChargeAt: nextMonth,
        status: 'ACTIVE',
        captureId: 'cap-pin87-sub2',
      },
    });
    sub2Id = sub2.id;
    const subB = await db.recurringSubscription.create({
      data: {
        organizationId: orgBId,
        memberId: memberBId,
        frequency: 'MONTHLY',
        amount: 7000,
        nextChargeAt: nextMonth,
        status: 'ACTIVE',
        captureId: 'cap-pin87-subB',
      },
    });
    subBId = subB.id;

    const donation1 = await db.donation.create({
      data: {
        organizationId: orgAId,
        memberId: memberA1Id,
        campaignId: campaignAId,
        amount: 10000,
        status: 'SUCCEEDED',
        recurringStatus: 'ACTIVE',
        sourceType: 'SUBSCRIPTION',
        subscriptionId: sub1Id,
        captureId: 'cap-pin87-d1',
      },
    });
    donation1Id = donation1.id;
    await db.donation.create({
      data: {
        organizationId: orgAId,
        memberId: memberA1Id,
        campaignId: campaignAId,
        amount: 10000,
        status: 'SUCCEEDED',
        recurringStatus: 'ACTIVE',
        sourceType: 'SUBSCRIPTION',
        subscriptionId: sub1Id,
        captureId: 'cap-pin87-d2',
      },
    });
    const donation3 = await db.donation.create({
      data: {
        organizationId: orgAId,
        memberId: memberA2Id,
        amount: 50000,
        status: 'SUCCEEDED',
        recurringStatus: 'ACTIVE',
        sourceType: 'SUBSCRIPTION',
        subscriptionId: sub2Id,
        captureId: 'cap-pin87-d3',
      },
    });
    donation3Id = donation3.id;
    await db.donation.create({
      data: {
        organizationId: orgBId,
        memberId: memberBId,
        amount: 7000,
        status: 'SUCCEEDED',
        recurringStatus: 'ACTIVE',
        sourceType: 'SUBSCRIPTION',
        subscriptionId: subBId,
        captureId: 'cap-pin87-dB',
      },
    });

    adminA = await login('admin-a@orga-pin87.cl', 'org-a-pin87');
    socio1 = await login('socio1@orga-pin87.cl', 'org-a-pin87');
    socio2 = await login('socio2@orga-pin87.cl', 'org-a-pin87');
    adminB = await login('admin-b@orgb-pin87.cl', 'org-b-pin87');
    socioB = await login('socio-b@orgb-pin87.cl', 'org-b-pin87');
  });

  afterAll(async () => {
    if (app) await app.close();
    if (previousTrust === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = previousTrust;
    }
  });

  describe('GET /subscriptions/me', () => {
    it('sin token → 401', async () => {
      await api().get('/subscriptions/me').expect(401);
    });

    it('devuelve solo las suscripciones del socio autenticado', async () => {
      const res = await auth('/subscriptions/me', socio1.access_token).expect(
        200,
      );
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].id).toBe(sub1Id);
      expect(res.body[0].status).toBe('ACTIVE');
      expect(res.body[0].frequency).toBe('MONTHLY');
      expect(typeof res.body[0].amount).toBe('number');
      expect(res.body[0].amount).toBe(10000);
      expect(res.body[0].donations).toHaveLength(2);
      expect(res.body[0].campaign?.id).toBe(campaignAId);
    });

    it('otro socio ve solo su propia suscripción', async () => {
      const res = await auth('/subscriptions/me', socio2.access_token).expect(
        200,
      );
      expect(res.body).toHaveLength(1);
      expect(res.body[0].id).toBe(sub2Id);
    });

    it('usuario sin ficha de socio → lista vacía', async () => {
      const res = await auth('/subscriptions/me', adminA.access_token).expect(
        200,
      );
      expect(res.body).toEqual([]);
    });

    it('aísla por organización: socio de org-b no ve nada de org-a', async () => {
      const res = await auth('/subscriptions/me', socioB.access_token).expect(
        200,
      );
      expect(res.body).toHaveLength(1);
      expect(res.body[0].id).toBe(subBId);
    });
  });

  describe('PATCH /subscriptions/:id', () => {
    it('el dueño puede pausar y se sincronizan sus donaciones', async () => {
      const res = await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(200);
      expect(res.body.id).toBe(sub1Id);
      expect(res.body.status).toBe('PAUSED');

      const [sub, donations] = await Promise.all([
        db.recurringSubscription.findUnique({ where: { id: sub1Id } }),
        db.donation.findMany({ where: { subscriptionId: sub1Id } }),
      ]);
      expect(sub?.status).toBe('PAUSED');
      expect(donations).toHaveLength(2);
      expect(donations.every((d) => d.recurringStatus === 'PAUSED')).toBe(true);
    });

    it('el dueño puede reanudar (ACTIVE) y las donaciones vuelven a ACTIVE', async () => {
      const res = await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ status: 'ACTIVE' })
        .expect(200);
      expect(res.body.status).toBe('ACTIVE');

      const donations = await db.donation.findMany({
        where: { subscriptionId: sub1Id },
      });
      expect(donations.every((d) => d.recurringStatus === 'ACTIVE')).toBe(true);
    });

    it('otro socio de la misma org no puede tocarla → 404 y estado intacto', async () => {
      await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${socio2.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(404);

      const sub = await db.recurringSubscription.findUnique({
        where: { id: sub1Id },
      });
      expect(sub?.status).toBe('ACTIVE');
    });

    it('usuario de otra organización no puede tocarla → 404 y estado intacto', async () => {
      await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${socioB.access_token}`)
        .send({ status: 'CANCELLED' })
        .expect(404);

      const sub = await db.recurringSubscription.findUnique({
        where: { id: sub1Id },
      });
      expect(sub?.status).toBe('ACTIVE');
    });

    it('el dueño puede cancelar y se sincronizan sus donaciones a CANCELLED', async () => {
      // sub2 pertenece a memberA2 → el dueño es socio2.
      const res = await api()
        .patch(`/subscriptions/${sub2Id}`)
        .set('Authorization', `Bearer ${socio2.access_token}`)
        .send({ status: 'CANCELLED' })
        .expect(200);
      expect(res.body.status).toBe('CANCELLED');

      const [sub, donation] = await Promise.all([
        db.recurringSubscription.findUnique({ where: { id: sub2Id } }),
        db.donation.findUnique({ where: { id: donation3Id } }),
      ]);
      expect(sub?.status).toBe('CANCELLED');
      expect(donation?.recurringStatus).toBe('CANCELLED');
    });

    it('un ADMIN de la org puede gestionarla aunque no tenga ficha de socio', async () => {
      const res = await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(200);
      expect(res.body.status).toBe('PAUSED');

      await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ status: 'ACTIVE' })
        .expect(200);
    });

    it('status inválido → 400', async () => {
      await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ status: 'SUSPENDED' })
        .expect(400);
    });

    it('frequency inválida → 400', async () => {
      await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ frequency: 'SEMANAL' })
        .expect(400);
    });

    it('amount menor a 1 → 400', async () => {
      await api()
        .patch(`/subscriptions/${sub1Id}`)
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ amount: 0 })
        .expect(400);
    });

    it('suscripción inexistente → 404', async () => {
      await api()
        .patch('/subscriptions/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(404);
    });
  });

  describe('GET /subscriptions (solo admin)', () => {
    it('un socio recibe 403', async () => {
      await auth('/subscriptions', socio1.access_token).expect(403);
    });

    it('el ADMIN de la org ve solo las suscripciones de su organización', async () => {
      const res = await auth('/subscriptions', adminA.access_token).expect(200);
      const ids = res.body.map((s: { id: string }) => s.id);
      expect(ids).toContain(sub1Id);
      expect(ids).toContain(sub2Id);
      expect(ids).not.toContain(subBId);
      expect(
        res.body.every(
          (s: { amount: unknown }) => typeof s.amount === 'number',
        ),
      ).toBe(true);
    });

    it('el ADMIN de otra org no ve suscripciones de org-a', async () => {
      const res = await auth('/subscriptions', adminB.access_token).expect(200);
      const ids = res.body.map((s: { id: string }) => s.id);
      expect(ids).toEqual([subBId]);
    });
  });

  describe('POST /subscriptions', () => {
    it('el socio crea una suscripción ACTIVE con nextChargeAt', async () => {
      const res = await api()
        .post('/subscriptions')
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({
          frequency: 'QUARTERLY',
          amount: 15000,
          campaignId: campaignAId,
        })
        .expect(201);
      expect(res.body.status).toBe('ACTIVE');
      expect(res.body.frequency).toBe('QUARTERLY');
      expect(res.body.amount).toBe(15000);
      expect(new Date(res.body.nextChargeAt).getTime()).toBeGreaterThan(
        Date.now(),
      );
    });

    it('campaña de otra organización → 404', async () => {
      await api()
        .post('/subscriptions')
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ frequency: 'MONTHLY', amount: 5000, campaignId: campaignBId })
        .expect(404);
    });

    it('usuario sin ficha de socio → 404', async () => {
      await api()
        .post('/subscriptions')
        .set('Authorization', `Bearer ${adminA.access_token}`)
        .send({ frequency: 'MONTHLY', amount: 5000 })
        .expect(404);
    });

    it('frequency inválida → 400', async () => {
      await api()
        .post('/subscriptions')
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ frequency: 'SEMANAL', amount: 5000 })
        .expect(400);
    });
  });

  describe('compatibilidad con PATCH /donations/recurring/:id', () => {
    it('pausar desde la donación también pausa la suscripción vinculada', async () => {
      await api()
        .patch(`/donations/recurring/${donation1Id}`)
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ status: 'PAUSED' })
        .expect(200);

      const [sub, donation] = await Promise.all([
        db.recurringSubscription.findUnique({ where: { id: sub1Id } }),
        db.donation.findUnique({ where: { id: donation1Id } }),
      ]);
      expect(sub?.status).toBe('PAUSED');
      expect(donation?.recurringStatus).toBe('PAUSED');
    });

    it('reanudar desde la donación también reanuda la suscripción', async () => {
      await api()
        .patch(`/donations/recurring/${donation1Id}`)
        .set('Authorization', `Bearer ${socio1.access_token}`)
        .send({ status: 'ACTIVE' })
        .expect(200);

      const [sub, donation] = await Promise.all([
        db.recurringSubscription.findUnique({ where: { id: sub1Id } }),
        db.donation.findUnique({ where: { id: donation1Id } }),
      ]);
      expect(sub?.status).toBe('ACTIVE');
      expect(donation?.recurringStatus).toBe('ACTIVE');
    });

    it('la ruta de donaciones de otro socio no afecta suscripciones ajenas', async () => {
      await api()
        .patch(`/donations/recurring/${donation1Id}`)
        .set('Authorization', `Bearer ${socio2.access_token}`)
        .send({ status: 'CANCELLED' })
        .expect(404);

      const sub = await db.recurringSubscription.findUnique({
        where: { id: sub1Id },
      });
      expect(sub?.status).toBe('ACTIVE');
    });
  });
});
