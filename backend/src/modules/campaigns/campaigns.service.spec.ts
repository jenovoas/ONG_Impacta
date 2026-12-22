import { NotFoundException } from '@nestjs/common';
import { CampaignsService } from './campaigns.service';

describe('CampaignsService P2P updates', () => {
  const orgId = 'org-1';
  const campaignId = 'campaign-1';
  const pageId = 'page-1';
  let prisma: any;
  let service: CampaignsService;

  beforeEach(() => {
    prisma = {
      campaignP2PPage: {
        findFirst: jest.fn().mockResolvedValue({ id: pageId }),
        update: jest.fn().mockResolvedValue({ id: pageId }),
        create: jest.fn().mockResolvedValue({ id: 'page-new' }),
      },
      campaign: {
        findFirst: jest.fn().mockResolvedValue({ id: campaignId }),
      },
      member: {
        findFirst: jest.fn().mockResolvedValue({ id: 'member-2' }),
      },
    };
    service = new CampaignsService(prisma);
  });

  it('updates page title, goal, and member within the tenant', async () => {
    const dto = {
      title: 'Nueva meta',
      personalGoal: 50000,
      memberId: 'member-2',
    };

    await service.updateP2PPage(orgId, campaignId, pageId, dto);

    expect(prisma.member.findFirst).toHaveBeenCalledWith({
      where: { id: 'member-2', organizationId: orgId, status: 'ACTIVE' },
      select: { id: true },
    });
    expect(prisma.campaignP2PPage.update).toHaveBeenCalledWith({
      where: { id: pageId, campaignId, organizationId: orgId },
      data: dto,
    });
  });

  it('allows clearing the personal goal with null', async () => {
    await service.updateP2PPage(orgId, campaignId, pageId, {
      personalGoal: null,
    });

    expect(prisma.campaignP2PPage.update).toHaveBeenCalledWith({
      where: { id: pageId, campaignId, organizationId: orgId },
      data: { personalGoal: null },
    });
  });

  it('rejects assigning a member outside the organization or inactive', async () => {
    prisma.member.findFirst.mockResolvedValue(null);

    await expect(
      service.updateP2PPage(orgId, campaignId, pageId, {
        memberId: 'member-foreign',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.campaignP2PPage.update).not.toHaveBeenCalled();
  });

  describe('createP2PPage', () => {
    it('rejects a campaign outside the actor organization', async () => {
      prisma.campaign.findFirst.mockResolvedValue(null);

      await expect(
        service.createP2PPage(orgId, 'campaign-foreign', {
          title: 'Meta',
          memberId: 'member-2',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.member.findFirst).not.toHaveBeenCalled();
      expect(prisma.campaignP2PPage.create).not.toHaveBeenCalled();
    });

    it('rejects a member outside the actor organization', async () => {
      prisma.campaign.findFirst.mockResolvedValue({ id: campaignId });
      prisma.member.findFirst.mockResolvedValue(null);

      await expect(
        service.createP2PPage(orgId, campaignId, {
          title: 'Meta',
          memberId: 'member-foreign',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.member.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'member-foreign',
          organizationId: orgId,
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      expect(prisma.campaignP2PPage.create).not.toHaveBeenCalled();
    });

    it('creates the page scoped to campaign, member and tenant', async () => {
      const result = await service.createP2PPage(orgId, campaignId, {
        title: 'Mi Meta Solidaria',
        memberId: 'member-2',
        personalGoal: 100000,
      });

      expect(result).toEqual({ id: 'page-new' });
      expect(prisma.campaign.findFirst).toHaveBeenCalledWith({
        where: { id: campaignId, organizationId: orgId },
        select: { id: true },
      });
      expect(prisma.campaignP2PPage.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          organizationId: orgId,
          campaignId,
          memberId: 'member-2',
          title: 'Mi Meta Solidaria',
          personalGoal: 100000,
        }),
      });
    });
  });

  describe('updateCampaign y completeCampaign', () => {
    it('actualiza endDate en la campaña', async () => {
      prisma.campaign.update = jest
        .fn()
        .mockResolvedValue({ id: campaignId, status: 'ACTIVE' });
      await service.updateCampaign(orgId, campaignId, {
        endDate: '2027-01-31T00:00:00.000Z',
      });

      expect(prisma.campaign.update).toHaveBeenCalledWith({
        where: { id: campaignId, organizationId: orgId },
        data: expect.objectContaining({
          endDate: new Date('2027-01-31T00:00:00.000Z'),
        }),
      });
    });

    it('completeCampaign devuelve el objeto Campaign y no un arreglo', async () => {
      prisma.campaignP2PPage.updateMany = jest
        .fn()
        .mockResolvedValue({ count: 1 });
      prisma.campaign.update = jest
        .fn()
        .mockResolvedValue({ id: campaignId, status: 'COMPLETED' });
      prisma.$transaction = jest.fn((operations: Promise<unknown>[]) =>
        Promise.all(operations),
      );

      const result = await service.completeCampaign(orgId, campaignId);

      expect(Array.isArray(result)).toBe(false);
      expect(result).toEqual({ id: campaignId, status: 'COMPLETED' });
      expect(prisma.campaignP2PPage.updateMany).toHaveBeenCalledWith({
        where: { campaignId, organizationId: orgId },
        data: { status: 'COMPLETED' },
      });
    });
  });

  describe('getPublicP2PPage', () => {
    it('returns only minimal public fields without ids, email or member data', async () => {
      const endDate = new Date('2026-12-31T00:00:00.000Z');
      prisma.campaignP2PPage.findFirst.mockResolvedValue({
        title: 'Meta publica',
        currentAmount: 40000,
        personalGoal: 100000,
        organization: { name: 'Org A', logo: 'https://cdn.example/logo.png' },
        campaign: {
          name: 'Campana',
          description: 'Descripcion pública',
          endDate,
        },
        donations: [
          { amount: 10000, createdAt: new Date('2026-12-01T00:00:00.000Z') },
        ],
      });

      const result = await service.getPublicP2PPage('meta-publica');

      expect(prisma.campaignP2PPage.findFirst).toHaveBeenCalledWith({
        where: { slug: 'meta-publica', status: 'ACTIVE' },
        select: {
          title: true,
          currentAmount: true,
          personalGoal: true,
          organization: { select: { name: true, logo: true } },
          campaign: {
            select: { name: true, description: true, endDate: true },
          },
          donations: {
            where: { status: 'SUCCEEDED' },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: { amount: true, createdAt: true },
          },
        },
      });
      expect(result).toEqual({
        title: 'Meta publica',
        currentAmount: 40000,
        personalGoal: 100000,
        percentRaised: 40,
        daysLeft: expect.any(Number),
        organization: {
          name: 'Org A',
          logo: 'https://cdn.example/logo.png',
        },
        campaign: {
          name: 'Campana',
          description: 'Descripcion pública',
          endDate,
        },
        donations: [
          { amount: 10000, createdAt: new Date('2026-12-01T00:00:00.000Z') },
        ],
      });
      expect(JSON.stringify(result)).not.toMatch(
        /organizationId|campaignId|memberId|"email"|firstName|lastName/,
      );
    });
  });
});
