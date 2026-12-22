import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';

@Controller('subscriptions')
@UseGuards(RolesGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  @Roles('SUPERADMIN', 'ADMIN')
  findAll(@CurrentTenant() orgId: string) {
    return this.subscriptionsService.findAllForAdmin(orgId);
  }

  @Get('me')
  findMine(@CurrentTenant() orgId: string, @CurrentUser() user: AuthUser) {
    return this.subscriptionsService.findMine(orgId, user);
  }

  @Post()
  create(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.subscriptionsService.createForUser(orgId, user, dto);
  }

  @Patch(':id')
  update(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateSubscriptionDto,
  ) {
    return this.subscriptionsService.updateForUser(orgId, user, id, dto);
  }
}
