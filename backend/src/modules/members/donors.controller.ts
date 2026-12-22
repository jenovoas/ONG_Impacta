import { Controller, Get, UseGuards } from '@nestjs/common';
import { MembersService } from './members.service';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';

@Controller('donors')
@UseGuards(RolesGuard)
export class DonorsController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  @Roles('SUPERADMIN', 'ADMIN', 'OPERATOR')
  findAll(@CurrentTenant() orgId: string) {
    return this.membersService.getDonorsSummary(orgId);
  }
}
