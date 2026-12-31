import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { CreateP2PPageDto } from './dto/p2p-page.dto';
import { UpdateP2PPageDto } from './dto/update-p2p-page.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';
import { MercadoPagoConfigService } from '../payments/mercadopago-config.service';
import { MercadoPagoClient } from '../payments/mercadopago.client';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: DatabaseService,
    @Optional() private readonly paymentsConfig?: MercadoPagoConfigService,
    @Optional() private readonly mercadoPagoClient?: MercadoPagoClient,
  ) {}

  async create(orgId: string, dto: CreateCampaignDto) {
    return this.prisma.campaign.create({
      data: {
        name: dto.name,
        description: dto.description,
        goalAmount: dto.goalAmount,
        endDate: dto.endDate,
        organizationId: orgId,
      },
    });
  }

  async findAll(orgId: string, status?: string) {
    return this.prisma.campaign.findMany({
      where: {
        organizationId: orgId,
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(orgId: string, id: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, organizationId: orgId },
      include: {
        _count: {
          select: { donations: { where: { status: 'SUCCEEDED' } } },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException(`Campaign with ID ${id} not found`);
    }

    return campaign;
  }

  async updateBalance(campaignId: string) {
    const successfulDonations = await this.prisma.donation.aggregate({
      where: { campaignId, status: 'SUCCEEDED' },
      _sum: { amount: true },
    });

    const total = successfulDonations._sum.amount || 0;

    return this.prisma.campaign.update({
      where: { id: campaignId },
      data: { currentAmount: total },
    });
  }

  async createP2PPage(
    orgId: string,
    campaignId: string,
    dto: CreateP2PPageDto,
  ) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId: orgId },
      select: { id: true },
    });
    if (!campaign) {
      throw new NotFoundException('Campaign not found in this organization');
    }

    const member = await this.prisma.member.findFirst({
      where: {
        id: dto.memberId,
        organizationId: orgId,
        status: 'ACTIVE',
      },
      select: { id: true },
    });
    if (!member) {
      throw new NotFoundException(
        'Active member not found in this organization',
      );
    }

    // Generate a simple unique slug
    const baseSlug = dto.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const uniqueSuffix = Math.random().toString(36).substring(2, 6);
    const slug = `${baseSlug}-${uniqueSuffix}`;

    return this.prisma.campaignP2PPage.create({
      data: {
        organizationId: orgId,
        campaignId,
        memberId: dto.memberId,
        title: dto.title,
        slug,
        personalGoal: dto.personalGoal,
      },
    });
  }

  async listP2PPages(orgId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId: orgId },
      select: { id: true },
    });
    if (!campaign) {
      throw new NotFoundException('Campaign not found in this organization');
    }

    return this.prisma.campaignP2PPage.findMany({
      where: { campaignId, organizationId: orgId },
      include: {
        member: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        campaign: { select: { id: true, name: true, status: true } },
        _count: { select: { donations: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listAllP2PPages(orgId: string) {
    return this.prisma.campaignP2PPage.findMany({
      where: { organizationId: orgId },
      include: {
        member: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        campaign: { select: { id: true, name: true, status: true } },
        _count: { select: { donations: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getP2PPageById(orgId: string, campaignId: string, pageId: string) {
    const page = await this.prisma.campaignP2PPage.findFirst({
      where: { id: pageId, campaignId, organizationId: orgId },
      include: {
        member: { select: { firstName: true, lastName: true } },
        campaign: {
          select: { name: true, goalAmount: true, currentAmount: true },
        },
      },
    });
    if (!page) throw new NotFoundException('P2P Page not found');
    return page;
  }

  async getPublicP2PPage(slug: string) {
    const page = await this.prisma.campaignP2PPage.findFirst({
      where: { slug, status: 'ACTIVE' },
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
          select: {
            amount: true,
            createdAt: true,
          },
        },
      },
    });

    if (!page) throw new NotFoundException('Public P2P Page not found');

    const raised = Number(page.currentAmount || 0);
    const goal = Number(page.personalGoal) || 1;
    const percentRaised = Math.min(100, Math.round((raised / goal) * 100));

    let daysLeft: number | null = null;
    if (page.campaign.endDate) {
      const ms = page.campaign.endDate.getTime() - new Date().getTime();
      daysLeft = Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
    }

    // Respuesta pública mínima: sin ids internos, sin email y sin datos de socios.
    return {
      title: page.title,
      currentAmount: page.currentAmount,
      personalGoal: page.personalGoal,
      percentRaised,
      daysLeft,
      organization: {
        name: page.organization.name,
        logo: page.organization.logo,
      },
      campaign: {
        name: page.campaign.name,
        description: page.campaign.description,
        endDate: page.campaign.endDate,
      },
      donations: page.donations.map((donation) => ({
        amount: donation.amount,
        createdAt: donation.createdAt,
      })),
    };
  }

  async getPublicP2PPaymentsStatus(slug: string) {
    const page = await this.prisma.campaignP2PPage.findFirst({
      where: { slug, status: 'ACTIVE' },
      select: {
        organization: { select: { id: true, slug: true, config: true } },
      },
    });
    if (!page) throw new NotFoundException('Public P2P Page not found');
    const activation = this.paymentsConfig
      ? this.paymentsConfig.resolveOrganization({
          id: page.organization.id,
          slug: page.organization.slug,
          config: page.organization.config,
        })
      : null;
    if (!activation || !activation.enabled || !this.mercadoPagoClient) {
      return { enabled: false };
    }
    // Fail-closed: solo se reportan pagos habilitados si la cuenta vendedora
    // queda confirmada como cuenta de prueba vía /users/me (cacheado en el
    // cliente). Nunca se expone el token ni la respuesta de Mercado Pago.
    try {
      await this.mercadoPagoClient.ensureTestAccount(activation.config);
    } catch {
      return { enabled: false };
    }
    return { enabled: true };
  }

  async updateP2PPage(
    orgId: string,
    campaignId: string,
    pageId: string,
    dto: UpdateP2PPageDto,
  ) {
    const page = await this.prisma.campaignP2PPage.findFirst({
      where: { id: pageId, campaignId, organizationId: orgId },
    });

    if (!page) {
      throw new NotFoundException('P2P Page not found');
    }

    if (dto.memberId) {
      const member = await this.prisma.member.findFirst({
        where: { id: dto.memberId, organizationId: orgId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!member) {
        throw new NotFoundException(
          'Active member not found in this organization',
        );
      }
    }

    // Cancellation must not affect currentAmount or donations
    return this.prisma.campaignP2PPage.update({
      where: { id: pageId, campaignId, organizationId: orgId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.memberId !== undefined ? { memberId: dto.memberId } : {}),
        ...(dto.personalGoal !== undefined
          ? { personalGoal: dto.personalGoal }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async completeCampaign(orgId: string, campaignId: string) {
    const existing = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId: orgId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Campaign not found');
    }

    const [campaign] = await this.prisma.$transaction([
      this.prisma.campaign.update({
        where: { id: campaignId, organizationId: orgId },
        data: { status: 'COMPLETED' },
      }),
      this.prisma.campaignP2PPage.updateMany({
        where: { campaignId, organizationId: orgId },
        data: { status: 'COMPLETED' },
      }),
    ]);
    return campaign;
  }

  async updateCampaign(orgId: string, id: string, dto: UpdateCampaignDto) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }
    return this.prisma.campaign.update({
      where: { id, organizationId: orgId },
      data: {
        name: dto.name,
        description: dto.description,
        status: dto.status,
        goalAmount: dto.goalAmount,
        ...(dto.endDate !== undefined
          ? { endDate: new Date(dto.endDate) }
          : {}),
      },
    });
  }
}
