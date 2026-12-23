import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '../../database/database.service';
import { AuthUser } from '../../auth/decorators/current-user.decorator';
import {
  CreateSubscriptionDto,
  type SubscriptionFrequency,
} from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';

const subscriptionInclude = {
  campaign: { select: { id: true, name: true, status: true } },
  donations: {
    select: {
      id: true,
      status: true,
      amount: true,
      captureId: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.RecurringSubscriptionInclude;

type SubscriptionWithRelations = Prisma.RecurringSubscriptionGetPayload<{
  include: typeof subscriptionInclude;
}>;

function presentSubscription(subscription: SubscriptionWithRelations) {
  return {
    ...subscription,
    amount: Number(subscription.amount),
    donations: subscription.donations.map((donation) => ({
      ...donation,
      amount: Number(donation.amount),
    })),
  };
}

function addFrequencyPeriod(
  from: Date,
  frequency: SubscriptionFrequency,
): Date {
  const next = new Date(from);
  if (frequency === 'MONTHLY') next.setMonth(next.getMonth() + 1);
  if (frequency === 'QUARTERLY') next.setMonth(next.getMonth() + 3);
  if (frequency === 'ANNUAL') next.setFullYear(next.getFullYear() + 1);
  return next;
}

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: DatabaseService) {}

  private isAdminRole(role?: string): boolean {
    return role === 'ADMIN' || role === 'SUPERADMIN';
  }

  private async findMemberForUser(orgId: string, user: AuthUser) {
    if (!user || (!user.email && !user.rut)) return null;
    const conditions: Prisma.MemberWhereInput[] = [];
    if (user.email) conditions.push({ email: user.email });
    if (user.rut) conditions.push({ rut: user.rut });
    return this.prisma.member.findFirst({
      where: { organizationId: orgId, OR: conditions },
      select: { id: true },
    });
  }

  async findAllForAdmin(orgId: string) {
    const subscriptions = await this.prisma.recurringSubscription.findMany({
      where: { organizationId: orgId },
      include: {
        member: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        campaign: { select: { id: true, name: true, status: true } },
        donations: {
          select: { status: true, amount: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return subscriptions.map((subscription) => {
      const succeeded = subscription.donations.filter(
        (donation) => donation.status === 'SUCCEEDED',
      );
      const { donations, member, ...rest } = subscription;
      return {
        ...rest,
        amount: Number(subscription.amount),
        member: {
          ...member,
          name: `${member.firstName} ${member.lastName}`.trim(),
        },
        donationsCount: donations.length,
        succeededCount: succeeded.length,
        totalSucceeded: succeeded.reduce(
          (total, donation) => total + Number(donation.amount),
          0,
        ),
        lastDonationAt: donations[0]?.createdAt ?? null,
      };
    });
  }

  async findMine(orgId: string, user: AuthUser) {
    const member = await this.findMemberForUser(orgId, user);
    if (!member) return [];

    const subscriptions = await this.prisma.recurringSubscription.findMany({
      where: { organizationId: orgId, memberId: member.id },
      include: subscriptionInclude,
      orderBy: { createdAt: 'desc' },
    });
    return subscriptions.map(presentSubscription);
  }

  async createForUser(
    orgId: string,
    user: AuthUser,
    dto: CreateSubscriptionDto,
  ) {
    const member = await this.findMemberForUser(orgId, user);
    if (!member) {
      throw new NotFoundException(
        'No hay ficha de socio asociada a tu usuario en esta organización',
      );
    }

    if (dto.campaignId) {
      const campaign = await this.prisma.campaign.findFirst({
        where: { id: dto.campaignId, organizationId: orgId },
        select: { id: true },
      });
      if (!campaign) {
        throw new NotFoundException(
          'Campaña no encontrada en esta organización',
        );
      }
    }

    const created = await this.prisma.recurringSubscription.create({
      data: {
        organizationId: orgId,
        memberId: member.id,
        campaignId: dto.campaignId ?? null,
        frequency: dto.frequency,
        amount: dto.amount,
        nextChargeAt: addFrequencyPeriod(new Date(), dto.frequency),
        status: 'ACTIVE',
      },
      include: subscriptionInclude,
    });
    return presentSubscription(created);
  }

  async updateForUser(
    orgId: string,
    user: AuthUser,
    id: string,
    dto: UpdateSubscriptionDto,
  ) {
    const subscription = await this.prisma.recurringSubscription.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!subscription) {
      throw new NotFoundException('Suscripción no encontrada');
    }

    if (!this.isAdminRole(user?.role)) {
      const member = await this.findMemberForUser(orgId, user);
      if (!member || subscription.memberId !== member.id) {
        throw new NotFoundException('Suscripción no encontrada');
      }
    }

    const data: Prisma.RecurringSubscriptionUpdateInput = {};
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.frequency !== undefined) {
      data.frequency = dto.frequency;
      data.nextChargeAt = addFrequencyPeriod(new Date(), dto.frequency);
    }
    if (dto.amount !== undefined) data.amount = dto.amount;

    const updated = await this.prisma.$transaction(async (tx) => {
      // Mismo orden que DonationsService.updateRecurringStatus: primero la
      // suscripción (lock de fila), luego todas sus donaciones.
      const subscriptionUpdated = await tx.recurringSubscription.update({
        where: { id: subscription.id },
        data,
        include: subscriptionInclude,
      });

      if (dto.status !== undefined) {
        await tx.donation.updateMany({
          where: { subscriptionId: subscription.id, organizationId: orgId },
          data: { recurringStatus: dto.status },
        });
      }

      return subscriptionUpdated;
    });

    return presentSubscription(updated);
  }
}
