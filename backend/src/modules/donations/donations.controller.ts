import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Res,
  Req,
  Headers,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request, Response } from 'express';
import { DonationsService } from './donations.service';
import { CreateDonationDto } from './dto/create-donation.dto';
import { UpdateRecurringDonationDto } from './dto/update-recurring-donation.dto';
import { DonationCallbackDto } from './dto/donation-callback.dto';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUser } from '../../auth/decorators/current-user.decorator';
import { Public } from '../../auth/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';

@Controller('donations')
@UseGuards(RolesGuard)
export class DonationsController {
  constructor(private readonly donationsService: DonationsService) {}

  @Post()
  @Roles('SUPERADMIN', 'ADMIN', 'OPERATOR', 'MEMBER')
  create(
    @CurrentTenant() orgId: string,
    @Body() createDonationDto: CreateDonationDto,
  ) {
    return this.donationsService.create(orgId, createDonationDto);
  }

  @Get()
  @Roles('SUPERADMIN', 'ADMIN', 'OPERATOR')
  findAll(@CurrentTenant() orgId: string) {
    return this.donationsService.findAll(orgId);
  }

  @Get('me')
  findMy(@CurrentTenant() orgId: string, @CurrentUser() user: AuthUser) {
    return this.donationsService.findMyDonations(orgId, user);
  }

  @Get(':id/receipt')
  async receipt(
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

  @Get(':id')
  @Roles('SUPERADMIN', 'ADMIN', 'OPERATOR')
  findOne(@CurrentTenant() orgId: string, @Param('id') id: string) {
    return this.donationsService.findOne(orgId, id);
  }

  @Patch('recurring/:id')
  updateRecurring(
    @CurrentTenant() orgId: string,
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateRecurringDonationDto,
  ) {
    return this.donationsService.updateRecurringStatus(
      orgId,
      user,
      id,
      dto.status,
    );
  }

  @Public()
  @Post('callback')
  handleCallback(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: DonationCallbackDto,
    @Headers('x-webhook-signature') signature?: string,
    @Headers('x-webhook-timestamp') timestamp?: string,
    @Headers('x-webhook-event-id') eventId?: string,
  ) {
    return this.donationsService.handleCallback({
      organizationId: body.organizationId,
      gatewayRef: body.gatewayRef,
      status: body.status,
      eventId,
      timestamp,
      signature,
      rawBody: req.rawBody,
    });
  }
}
