import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PublicationsService } from './publications.service';
import { CreatePublicationDto } from './dto/create-publication.dto';
import { UpdatePublicationDto } from './dto/update-publication.dto';
import { ListPublicationsQueryDto } from './dto/list-publications-query.dto';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';

@Controller('publications')
@UseGuards(RolesGuard)
export class PublicationsController {
  constructor(private readonly publicationsService: PublicationsService) {}

  @Get()
  findAll(
    @CurrentTenant() orgId: string,
    @Query() query: ListPublicationsQueryDto,
  ) {
    return this.publicationsService.findAll(orgId, query);
  }

  @Get(':id')
  findOne(@CurrentTenant() orgId: string, @Param('id') id: string) {
    return this.publicationsService.findOne(orgId, id);
  }

  @Post()
  @Roles('ADMIN', 'SUPERADMIN')
  create(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePublicationDto,
  ) {
    return this.publicationsService.create(orgId, dto, user);
  }

  @Patch(':id')
  @Roles('ADMIN', 'SUPERADMIN')
  update(
    @CurrentTenant() orgId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePublicationDto,
  ) {
    return this.publicationsService.update(orgId, id, dto);
  }
}
