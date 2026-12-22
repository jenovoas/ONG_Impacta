import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: DatabaseService) {}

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
}
