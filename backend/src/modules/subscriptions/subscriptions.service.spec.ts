import { NotFoundException } from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { AuthUser } from '../../auth/decorators/current-user.decorator';

describe('SubscriptionsService', () => {
  const orgId = 'org-1';
  let prisma: any;
  let service: SubscriptionsService;

  const memberUser: AuthUser = {
    id: 'user-member',
    email: 'socio@org.cl',
    orgId,
    role: 'MEMBER',
  };
  const adminUser: AuthUser = {
    id: 'user-admin',
    email: 'admin@org.cl',
    orgId,
    role: 'ADMIN',
  };

  beforeEach(() => {
    prisma = {
      member: { findFirst: jest.fn() },
      campaign: { findFirst: jest.fn() },
      recurringSubscription: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      donation: { updateMany: jest.fn() },
      $transaction: jest.fn(),
    };
    service = new SubscriptionsService(prisma);
  });

  it('findMine devuelve [] si el usuario no tiene ficha de socio', async () => {
    prisma.member.findFirst.mockResolvedValue(null);
    expect(await service.findMine(orgId, memberUser)).toEqual([]);
  });

  it('createForUser exige ficha de socio y campaña de la misma organización', async () => {
    prisma.member.findFirst.mockResolvedValue(null);
    await expect(
      service.createForUser(orgId, memberUser, {
        frequency: 'MONTHLY',
        amount: 5000,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    prisma.member.findFirst.mockResolvedValue({ id: 'member-1' });
    prisma.campaign.findFirst.mockResolvedValue(null);
    await expect(
      service.createForUser(orgId, memberUser, {
        frequency: 'MONTHLY',
        amount: 5000,
        campaignId: 'campaign-ajena',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.recurringSubscription.create).not.toHaveBeenCalled();
  });

  it('createForUser crea suscripción ACTIVE sin invocar pasarela ni crear donaciones', async () => {
    prisma.member.findFirst.mockResolvedValue({ id: 'member-1' });
    prisma.campaign.findFirst.mockResolvedValue({ id: 'campaign-1' });
    prisma.recurringSubscription.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id: 'sub-1',
        ...data,
        campaign: { id: data.campaignId, name: 'Campaña', status: 'ACTIVE' },
        donations: [],
      }),
    );

    const created = await service.createForUser(orgId, memberUser, {
      frequency: 'QUARTERLY',
      amount: 10000,
      campaignId: 'campaign-1',
    });

    expect(prisma.recurringSubscription.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: orgId,
          memberId: 'member-1',
          frequency: 'QUARTERLY',
          amount: 10000,
          status: 'ACTIVE',
          nextChargeAt: expect.any(Date),
        }),
      }),
    );
    expect(created.amount).toBe(10000);
    expect(created.captureId).toBeUndefined();
  });

  it('updateForUser aísla suscripciones ajenas y permite a ADMIN sin Member', async () => {
    prisma.recurringSubscription.findFirst
      .mockResolvedValueOnce({
        id: 'sub-ajena',
        organizationId: orgId,
        memberId: 'otro-miembro',
      })
      .mockResolvedValueOnce({
        id: 'sub-ajena',
        organizationId: orgId,
        memberId: 'otro-miembro',
      });
    prisma.member.findFirst.mockResolvedValue({ id: 'member-1' });
    await expect(
      service.updateForUser(orgId, memberUser, 'sub-ajena', {
        status: 'PAUSED',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const tx = {
      recurringSubscription: {
        update: jest.fn().mockResolvedValue({
          id: 'sub-ajena',
          organizationId: orgId,
          memberId: 'otro-miembro',
          amount: 10000,
          status: 'CANCELLED',
          campaign: null,
          donations: [],
        }),
      },
      donation: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
    };
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    const updated = await service.updateForUser(orgId, adminUser, 'sub-ajena', {
      status: 'CANCELLED',
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.recurringSubscription.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sub-ajena' },
        data: expect.objectContaining({ status: 'CANCELLED' }),
      }),
    );
    expect(tx.donation.updateMany).toHaveBeenCalledWith({
      where: { subscriptionId: 'sub-ajena', organizationId: orgId },
      data: { recurringStatus: 'CANCELLED' },
    });
    expect(
      tx.recurringSubscription.update.mock.invocationCallOrder[0],
    ).toBeLessThan(tx.donation.updateMany.mock.invocationCallOrder[0]);
    expect(updated.status).toBe('CANCELLED');
  });

  it('findAllForAdmin agrega donaciones exitosas y no cruza organizaciones', async () => {
    prisma.recurringSubscription.findMany.mockResolvedValue([
      {
        id: 'sub-1',
        organizationId: orgId,
        memberId: 'member-1',
        frequency: 'MONTHLY',
        amount: 12000,
        status: 'ACTIVE',
        member: {
          id: 'member-1',
          firstName: 'Ana',
          lastName: 'Pérez',
          email: 'ana@org.cl',
        },
        campaign: null,
        donations: [
          {
            status: 'SUCCEEDED',
            amount: 12000,
            createdAt: new Date('2026-12-01T00:00:00Z'),
          },
          {
            status: 'FAILED',
            amount: 12000,
            createdAt: new Date('2026-11-01T00:00:00Z'),
          },
        ],
      },
    ]);

    const result = await service.findAllForAdmin(orgId);

    expect(prisma.recurringSubscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: orgId } }),
    );
    expect(result[0]).toMatchObject({
      id: 'sub-1',
      amount: 12000,
      donationsCount: 2,
      succeededCount: 1,
      totalSucceeded: 12000,
    });
    expect(result[0].member.name).toBe('Ana Pérez');
  });
});
