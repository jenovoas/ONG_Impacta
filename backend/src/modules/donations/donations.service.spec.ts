import { Test, TestingModule } from '@nestjs/testing';
import { DonationsService } from './donations.service';
import { DatabaseService } from '../../database/database.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { NotFoundException } from '@nestjs/common';
import { AuthUser } from '../../auth/decorators/current-user.decorator';
import { signDonationsWebhook } from './webhook-signature';

describe('DonationsService (portal donante)', () => {
  let service: DonationsService;
  let prisma: any;
  let logger: any;

  const orgId = 'org-1';
  const member = {
    id: 'member-1',
    organizationId: orgId,
    email: 'donante@example.com',
    rut: '11111111-1',
    firstName: 'Ana',
    lastName: 'Perez',
  };

  const user: AuthUser = {
    id: 'user-1',
    email: 'donante@example.com',
    orgId,
    role: 'VIEWER',
  };

  beforeEach(async () => {
    prisma = {
      member: {
        findFirst: jest.fn(),
      },
      donation: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      campaign: {
        findUnique: jest.fn(),
      },
      campaignP2PPage: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DonationsService,
        { provide: DatabaseService, useValue: prisma },
        { provide: CampaignsService, useValue: { updateBalance: jest.fn() } },
      ],
    }).compile();

    service = module.get<DonationsService>(DonationsService);
    logger = (service as any).logger;
    jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findMyDonations', () => {
    it('resuelve el member por email y devuelve solo sus donaciones ordenadas desc', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.donation.findMany.mockResolvedValue([
        { id: 'd-2', organizationId: orgId, memberId: 'member-1', amount: 100 },
        { id: 'd-1', organizationId: orgId, memberId: 'member-1', amount: 50 },
      ]);

      const result = await service.findMyDonations(orgId, user);

      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: {
          organizationId: orgId,
          OR: [{ email: 'donante@example.com' }],
        },
      });
      expect(prisma.donation.findMany).toHaveBeenCalledWith({
        where: { organizationId: orgId, memberId: 'member-1' },
        include: { campaign: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toHaveLength(2);
    });

    it('resuelve el member por rut cuando el user lo trae', async () => {
      const userWithRut: AuthUser = { ...user, rut: '11111111-1' };
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.donation.findMany.mockResolvedValue([]);

      await service.findMyDonations(orgId, userWithRut);

      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: {
          organizationId: orgId,
          OR: [{ email: 'donante@example.com' }, { rut: '11111111-1' }],
        },
      });
    });

    it('devuelve [] (no error) si el member no existe', async () => {
      prisma.member.findFirst.mockResolvedValue(null);

      const result = await service.findMyDonations(orgId, user);

      expect(result).toEqual([]);
      expect(prisma.donation.findMany).not.toHaveBeenCalled();
    });
  });

  describe('confirmDonation', () => {
    it('increments the P2P page and parent campaign atomically once', async () => {
      const existing = {
        id: 'donation-1',
        organizationId: orgId,
        amount: 250,
        status: 'PENDING',
        p2pPageId: 'page-1',
        campaignId: 'campaign-1',
        p2pPage: { id: 'page-1', campaignId: 'campaign-1' },
      };
      const tx = {
        donation: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce(existing)
            .mockResolvedValueOnce({
              ...existing,
              status: 'SUCCEEDED',
              p2pPage: undefined,
            }),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        campaignP2PPage: { update: jest.fn() },
        campaign: { update: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      await service.confirmDonation(
        { captureId: 'capture-1', organizationId: orgId },
        'SUCCEEDED',
      );

      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'Serializable',
      });
      expect(tx.donation.findFirst).toHaveBeenCalledWith({
        where: {
          captureId: 'capture-1',
          organizationId: orgId,
        },
        include: { p2pPage: { select: { id: true, campaignId: true } } },
      });
      expect(tx.donation.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'donation-1',
          organizationId: orgId,
          status: { in: ['PENDING', 'FAILED'] },
        },
        data: { status: 'SUCCEEDED', captureId: 'capture-1' },
      });
      expect(tx.campaignP2PPage.update).toHaveBeenCalledWith({
        where: { id: 'page-1', organizationId: orgId },
        data: { currentAmount: { increment: 250 } },
      });
      expect(tx.campaign.update).toHaveBeenCalledWith({
        where: { id: 'campaign-1', organizationId: orgId },
        data: { currentAmount: { increment: 250 } },
      });
    });

    it('does not apply the same successful donation twice', async () => {
      const existing = {
        id: 'donation-1',
        organizationId: orgId,
        amount: 250,
        status: 'SUCCEEDED',
        p2pPageId: 'page-1',
        p2pPage: { id: 'page-1', campaignId: 'campaign-1' },
      };
      const tx = {
        donation: {
          findFirst: jest.fn().mockResolvedValue(existing),
          updateMany: jest.fn(),
        },
        campaignP2PPage: { update: jest.fn() },
        campaign: { update: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      await service.confirmDonation(
        { captureId: 'capture-1', organizationId: orgId },
        'SUCCEEDED',
      );

      expect(tx.donation.updateMany).not.toHaveBeenCalled();
      expect(tx.campaignP2PPage.update).not.toHaveBeenCalled();
      expect(tx.campaign.update).not.toHaveBeenCalled();
    });

    it('allows FAILED -> SUCCEEDED for a verified approved payment with another captureId and increments counters once', async () => {
      const existing = {
        id: 'donation-1',
        organizationId: orgId,
        amount: 250,
        status: 'FAILED',
        captureId: 'rejected-capture',
        p2pPageId: 'page-1',
        p2pPage: { id: 'page-1', campaignId: 'campaign-1' },
      };
      const tx = {
        donation: {
          findFirst: jest
            .fn()
            .mockResolvedValueOnce(existing)
            .mockResolvedValueOnce({
              ...existing,
              status: 'SUCCEEDED',
              captureId: 'approved-capture',
              p2pPage: undefined,
            }),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        campaignP2PPage: { update: jest.fn() },
        campaign: { update: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      const result = await service.confirmDonation(
        { captureId: 'approved-capture', organizationId: orgId },
        'SUCCEEDED',
      );

      expect(result.status).toBe('SUCCEEDED');
      expect(tx.donation.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'donation-1',
          organizationId: orgId,
          status: { in: ['PENDING', 'FAILED'] },
        },
        data: { status: 'SUCCEEDED', captureId: 'approved-capture' },
      });
      expect(tx.campaignP2PPage.update).toHaveBeenCalledWith({
        where: { id: 'page-1', organizationId: orgId },
        data: { currentAmount: { increment: 250 } },
      });
      expect(tx.campaign.update).toHaveBeenCalledWith({
        where: { id: 'campaign-1', organizationId: orgId },
        data: { currentAmount: { increment: 250 } },
      });
    });

    it('never downgrades SUCCEEDED to FAILED on a later rejected notice', async () => {
      const existing = {
        id: 'donation-1',
        organizationId: orgId,
        amount: 250,
        status: 'SUCCEEDED',
        p2pPageId: 'page-1',
        p2pPage: { id: 'page-1', campaignId: 'campaign-1' },
      };
      const tx = {
        donation: {
          findFirst: jest.fn().mockResolvedValue(existing),
          updateMany: jest.fn(),
        },
        campaignP2PPage: { update: jest.fn() },
        campaign: { update: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      const result = await service.confirmDonation(
        { captureId: 'rejected-capture', organizationId: orgId },
        'FAILED',
      );

      expect(result).toBe(existing);
      expect(tx.donation.updateMany).not.toHaveBeenCalled();
      expect(tx.campaignP2PPage.update).not.toHaveBeenCalled();
      expect(tx.campaign.update).not.toHaveBeenCalled();
    });

    it('lanza error si no hay organizationId', async () => {
      await expect(
        service.confirmDonation(
          { gatewayRef: 'mock_ref_1' } as any,
          'SUCCEEDED',
        ),
      ).rejects.toThrow('organizationId is required');
    });

    it('records eventId and rejects a replay within the same organization', async () => {
      const tx = {
        donationWebhookEvent: {
          findUnique: jest.fn().mockResolvedValue({ id: 'evt-row' }),
          create: jest.fn(),
        },
        donation: {
          findFirst: jest.fn(),
          updateMany: jest.fn(),
        },
        campaignP2PPage: { update: jest.fn() },
        campaign: { update: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      await expect(
        service.confirmDonation(
          { gatewayRef: 'mock_ref_1', organizationId: orgId },
          'SUCCEEDED',
          { eventId: 'evt-1' },
        ),
      ).rejects.toThrow('Replay de webhook detectado');

      expect(tx.donationWebhookEvent.findUnique).toHaveBeenCalledWith({
        where: {
          organizationId_eventId: {
            organizationId: orgId,
            eventId: 'evt-1',
          },
        },
        select: { id: true },
      });
      expect(tx.donation.findFirst).not.toHaveBeenCalled();
      expect(tx.donation.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('handleCallback', () => {
    const originalSecret = process.env.DONATIONS_WEBHOOK_SECRET;

    afterEach(() => {
      if (originalSecret === undefined) {
        delete process.env.DONATIONS_WEBHOOK_SECRET;
      } else {
        process.env.DONATIONS_WEBHOOK_SECRET = originalSecret;
      }
    });

    it('rechaza con 503 si no hay secreto configurado', async () => {
      delete process.env.DONATIONS_WEBHOOK_SECRET;
      await expect(
        service.handleCallback({
          organizationId: orgId,
          gatewayRef: 'mock_ref_1',
          status: 'SUCCEEDED',
          eventId: 'evt-1',
          timestamp: '1700000000',
          signature: 'a'.repeat(64),
          rawBody: Buffer.from('{}'),
        }),
      ).rejects.toMatchObject({ status: 503 });
    });

    it('rechaza firma inválida con 401', async () => {
      process.env.DONATIONS_WEBHOOK_SECRET = 'secret';
      const now = Math.floor(Date.now() / 1000).toString();
      await expect(
        service.handleCallback({
          organizationId: orgId,
          gatewayRef: 'mock_ref_1',
          status: 'SUCCEEDED',
          eventId: 'evt-invalid',
          timestamp: now,
          signature: 'f'.repeat(64),
          rawBody: Buffer.from('{"a":1}'),
        }),
      ).rejects.toMatchObject({ status: 401 });
    });

    it('rechaza timestamp fuera de ventana con 401', async () => {
      process.env.DONATIONS_WEBHOOK_SECRET = 'secret';
      await expect(
        service.handleCallback({
          organizationId: orgId,
          gatewayRef: 'mock_ref_1',
          status: 'SUCCEEDED',
          eventId: 'evt-old',
          timestamp: '1000000000',
          signature: 'f'.repeat(64),
          rawBody: Buffer.from('{}'),
        }),
      ).rejects.toMatchObject({ status: 401 });
    });

    it('valida firma y delega en confirmDonation con organización y eventId', async () => {
      process.env.DONATIONS_WEBHOOK_SECRET = 'secret';
      const now = Math.floor(Date.now() / 1000).toString();
      const eventId = 'evt-valid';
      const rawBody = Buffer.from(
        JSON.stringify({
          gatewayRef: 'mock_ref_1',
          status: 'SUCCEEDED',
          organizationId: orgId,
        }),
      );
      const signature = signDonationsWebhook('secret', now, eventId, rawBody);
      const confirmSpy = jest
        .spyOn(service, 'confirmDonation')
        .mockResolvedValue({ id: 'donation-1' } as any);

      await service.handleCallback({
        organizationId: orgId,
        gatewayRef: 'mock_ref_1',
        status: 'SUCCEEDED',
        eventId,
        timestamp: now,
        signature: `sha256=${signature}`,
        rawBody,
      });

      expect(confirmSpy).toHaveBeenCalledWith(
        { gatewayRef: 'mock_ref_1', organizationId: orgId },
        'SUCCEEDED',
        { eventId },
      );
    });
  });

  describe('create', () => {
    it('rejects a P2P page paired with a different campaign', async () => {
      prisma.campaign.findUnique.mockResolvedValue({
        id: 'campaign-2',
        organizationId: orgId,
      });
      prisma.campaignP2PPage.findUnique.mockResolvedValue({
        id: 'page-1',
        organizationId: orgId,
        campaignId: 'campaign-1',
      });

      await expect(
        service.create(orgId, {
          amount: 100,
          campaignId: 'campaign-2',
          p2pPageId: 'page-1',
        }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.donation.create).not.toHaveBeenCalled();
    });
  });

  describe('generateReceiptPdf', () => {
    it('genera un buffer PDF para una donacion propia', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.donation.findFirst.mockResolvedValue({
        id: 'd-1',
        organizationId: orgId,
        memberId: 'member-1',
        amount: 25000,
        status: 'SUCCEEDED',
        createdAt: new Date('2026-01-15T00:00:00Z'),
        campaign: { name: 'Salvar Pinguinos' },
        organization: { name: 'ONG Impacta', slug: 'impacta' },
        member,
      });

      const pdf = await service.generateReceiptPdf(orgId, user, 'd-1');

      expect(Buffer.isBuffer(pdf)).toBe(true);
      // Un PDF válido parte con %PDF
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    });

    it('permite a ADMIN sin fila Member generar el recibo de su organización', async () => {
      const admin: AuthUser = {
        id: 'admin-1',
        email: 'admin@example.com',
        orgId,
        role: 'ADMIN',
      };
      prisma.donation.findFirst.mockResolvedValue({
        id: 'd-admin',
        organizationId: orgId,
        memberId: null,
        amount: 12000,
        status: 'SUCCEEDED',
        createdAt: new Date('2026-01-15T00:00:00Z'),
        campaign: null,
        organization: { name: 'ONG Impacta', slug: 'impacta' },
        member: null,
      });

      const pdf = await service.generateReceiptPdf(orgId, admin, 'd-admin');

      expect(prisma.member.findFirst).not.toHaveBeenCalled();
      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    });

    it('lanza 404 si el member del donante no existe (denied_attempt loggeado)', async () => {
      prisma.member.findFirst.mockResolvedValue(null);

      await expect(
        service.generateReceiptPdf(orgId, user, 'd-1'),
      ).rejects.toThrow(NotFoundException);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('denied_attempt'),
      );
    });

    it('lanza 404 (no 403) si la donacion no es del donante o de otra org', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.donation.findFirst.mockResolvedValue({
        id: 'd-otra',
        organizationId: 'org-otra',
        memberId: 'member-otro',
        amount: 100,
      });

      await expect(
        service.generateReceiptPdf(orgId, user, 'd-otra'),
      ).rejects.toThrow(NotFoundException);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('denied_attempt'),
      );
    });
  });

  describe('updateRecurringStatus', () => {
    it('permite a ADMIN sin fila Member actualizar una recurrencia de su organización', async () => {
      const admin: AuthUser = {
        id: 'admin-1',
        email: 'admin@example.com',
        orgId,
        role: 'ADMIN',
      };
      prisma.donation.findFirst.mockResolvedValue({
        id: 'd-1',
        organizationId: orgId,
        memberId: 'member-1',
      });
      const tx = {
        donation: {
          update: jest.fn().mockResolvedValue({
            id: 'd-1',
            recurringStatus: 'PAUSED',
          }),
          updateMany: jest.fn(),
          findFirst: jest.fn(),
        },
        recurringSubscription: { updateMany: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      const result = await service.updateRecurringStatus(
        orgId,
        admin,
        'd-1',
        'PAUSED',
      );

      expect(prisma.member.findFirst).not.toHaveBeenCalled();
      expect(tx.donation.update).toHaveBeenCalledWith({
        where: { id: 'd-1' },
        data: { recurringStatus: 'PAUSED' },
      });
      expect(result.recurringStatus).toBe('PAUSED');
    });

    it('actualiza recurringStatus si la donacion pertenece al donante', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.donation.findFirst.mockResolvedValue({
        id: 'd-1',
        organizationId: orgId,
        memberId: 'member-1',
      });
      const tx = {
        donation: {
          update: jest.fn().mockResolvedValue({
            id: 'd-1',
            recurringStatus: 'PAUSED',
          }),
          updateMany: jest.fn(),
          findFirst: jest.fn(),
        },
        recurringSubscription: { updateMany: jest.fn() },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      const result = await service.updateRecurringStatus(
        orgId,
        user,
        'd-1',
        'PAUSED',
      );

      expect(tx.donation.update).toHaveBeenCalledWith({
        where: { id: 'd-1' },
        data: { recurringStatus: 'PAUSED' },
      });
      expect(result.recurringStatus).toBe('PAUSED');
    });

    it('sincroniza suscripción y todas las donaciones de la misma suscripción en una transacción', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.donation.findFirst.mockResolvedValue({
        id: 'd-1',
        organizationId: orgId,
        memberId: 'member-1',
        subscriptionId: 'sub-1',
      });
      const tx = {
        donation: {
          update: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 2 }),
          findFirst: jest.fn().mockResolvedValue({
            id: 'd-1',
            organizationId: orgId,
            subscriptionId: 'sub-1',
            recurringStatus: 'CANCELLED',
          }),
        },
        recurringSubscription: {
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      };
      prisma.$transaction.mockImplementation((callback) => callback(tx));

      const result = await service.updateRecurringStatus(
        orgId,
        user,
        'd-1',
        'CANCELLED',
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.recurringSubscription.updateMany).toHaveBeenCalledWith({
        where: { id: 'sub-1', organizationId: orgId },
        data: { status: 'CANCELLED' },
      });
      expect(tx.donation.updateMany).toHaveBeenCalledWith({
        where: { subscriptionId: 'sub-1', organizationId: orgId },
        data: { recurringStatus: 'CANCELLED' },
      });
      expect(tx.donation.update).not.toHaveBeenCalled();
      expect(tx.donation.findFirst).toHaveBeenCalledWith({
        where: { id: 'd-1', organizationId: orgId },
      });
      expect(result.recurringStatus).toBe('CANCELLED');
    });

    it('lanza 404 si la donacion no es del donante', async () => {
      prisma.member.findFirst.mockResolvedValue(member);
      prisma.donation.findFirst.mockResolvedValue({
        id: 'd-otra',
        organizationId: orgId,
        memberId: 'member-otro',
      });

      await expect(
        service.updateRecurringStatus(orgId, user, 'd-otra', 'CANCELLED'),
      ).rejects.toThrow(NotFoundException);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('denied_attempt'),
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('lanza 404 si el member no existe', async () => {
      prisma.member.findFirst.mockResolvedValue(null);

      await expect(
        service.updateRecurringStatus(orgId, user, 'd-1', 'ACTIVE'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
