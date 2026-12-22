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
      },
      member: { findFirst: jest.fn().mockResolvedValue({ id: 'member-2' }) },
    };
    service = new CampaignsService(prisma);
  });

  it('updates page title, goal, and member', async () => {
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
      where: { id: pageId },
      data: dto,
    });
  });

  it('allows clearing the personal goal with null', async () => {
    await service.updateP2PPage(orgId, campaignId, pageId, {
      personalGoal: null,
    });

    expect(prisma.campaignP2PPage.update).toHaveBeenCalledWith({
      where: { id: pageId },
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
});
