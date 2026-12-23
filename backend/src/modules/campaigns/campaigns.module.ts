import { Module } from '@nestjs/common';
import { CampaignsService } from './campaigns.service';
import { CampaignsController } from './campaigns.controller';
import { P2pController } from './p2p.controller';
import { P2pPagesController } from './p2p-pages.controller';
import { DatabaseModule } from '../../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [CampaignsController, P2pController, P2pPagesController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
