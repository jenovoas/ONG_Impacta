import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { SubscriptionsService } from './subscriptions.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { DonationsService } from '../donations/donations.service';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';

@Controller('portal')
@UseGuards(RolesGuard)
export class PortalController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    private readonly donationsService: DonationsService,
  ) {}

  @Get('donations')
  findMyDonations(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.donationsService.findMyDonations(orgId, user);
  }

  @Get('donations/:id/receipt')
  async donationReceipt(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const pdf = await this.donationsService.generateReceiptPdf(orgId, user, id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="recibo-${id}.pdf"`,
    });
    res.send(pdf);
  }

  @Get('subscriptions')
  findMySubscriptions(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptionsService.findMine(orgId, user);
  }

  @Post('subscriptions')
  createSubscription(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.subscriptionsService.createForUser(orgId, user, dto);
  }

  @Patch('subscriptions/:id')
  updateSubscription(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateSubscriptionDto,
  ) {
    return this.subscriptionsService.updateForUser(orgId, user, id, dto);
  }
}
