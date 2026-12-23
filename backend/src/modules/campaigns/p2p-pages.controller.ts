import { Controller, Get } from '@nestjs/common';
import { CampaignsService } from './campaigns.service';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';

@Controller('p2p-pages')
export class P2pPagesController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  findAll(@CurrentTenant() orgId: string) {
    return this.campaignsService.listAllP2PPages(orgId);
  }
}
