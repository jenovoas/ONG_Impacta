import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { Public } from '../../auth/decorators/public.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';

@Controller('organizations')
@UseGuards(RolesGuard)
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Public()
  @Get('public-stats')
  getPublicStats() {
    return this.organizationsService.getPublicStats();
  }

  @Public()
  @Get('slug/:slug')
  findBySlug(@Param('slug') slug: string) {
    return this.organizationsService.findBySlug(slug);
  }

  @Get('me/summary')
  @Roles('SUPERADMIN', 'ADMIN', 'OPERATOR', 'MEMBER', 'VIEWER')
  getSummary(@CurrentTenant() orgId: string) {
    return this.organizationsService.getSummary(orgId);
  }

  @Get('me')
  @Roles('SUPERADMIN', 'ADMIN', 'OPERATOR', 'MEMBER', 'VIEWER')
  getMe(@CurrentTenant() orgId: string) {
    return this.organizationsService.findOne(orgId);
  }

  @Post()
  @Roles('SUPERADMIN')
  create(@Body() createOrganizationDto: CreateOrganizationDto) {
    return this.organizationsService.create(createOrganizationDto);
  }

  @Get()
  @Roles('SUPERADMIN')
  findAll() {
    return this.organizationsService.findAll();
  }

  @Get(':id')
  @Roles('SUPERADMIN', 'ADMIN', 'OPERATOR', 'MEMBER', 'VIEWER')
  findOne(
    @Param('id') id: string,
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (user.role !== 'SUPERADMIN' && id !== orgId) {
      throw new ForbiddenException(
        'No tienes permiso para acceder a otra organización',
      );
    }
    return this.organizationsService.findOne(id);
  }
}
