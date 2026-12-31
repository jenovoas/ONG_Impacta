import { Module } from '@nestjs/common';
import { DonationsService } from './donations.service';
import { DonationsController } from './donations.controller';
import { PublicDonationsController } from './public-donations.controller';
import { ReceiptsController } from './receipts.controller';
import { DatabaseModule } from '../../database/database.module';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { PaymentsCoreModule } from '../payments/payments-core.module';

@Module({
  imports: [DatabaseModule, CampaignsModule, PaymentsCoreModule],
  controllers: [
    DonationsController,
    PublicDonationsController,
    ReceiptsController,
  ],
  providers: [DonationsService],
  exports: [DonationsService],
})
export class DonationsModule {}
