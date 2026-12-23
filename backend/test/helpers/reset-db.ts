import { PrismaClient } from '@prisma/client';

export async function resetDb(prisma: PrismaClient) {
  const tables = [
    'Publication',
    'DonationWebhookEvent',
    'DemoRequest',
    'Mission',
    'Species',
    'Donation',
    'CampaignP2PPage',
    'RecurringSubscription',
    'Campaign',
    'Member',
    'User',
    'Organization',
  ];
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE;`,
  );
}
