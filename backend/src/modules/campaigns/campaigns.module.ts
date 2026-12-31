import { Module } from '@nestjs/common';
import { CampaignsService } from './campaigns.service';
import { CampaignsController } from './campaigns.controller';
import { P2pController } from './p2p.controller';
import { P2pPagesController } from './p2p-pages.controller';
import { DatabaseModule } from '../../database/database.module';
import { PaymentsCoreModule } from '../payments/payments-core.module';

@Module({
  imports: [DatabaseModule, PaymentsCoreModule],
  controllers: [CampaignsController, P2pController, P2pPagesController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
