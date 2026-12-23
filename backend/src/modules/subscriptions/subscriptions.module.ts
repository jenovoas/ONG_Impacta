import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { DonationsModule } from '../donations/donations.module';
import { SubscriptionsController } from './subscriptions.controller';
import { PortalController } from './portal.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [DatabaseModule, DonationsModule],
  controllers: [SubscriptionsController, PortalController],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
