import { Body, Controller, Param, Post } from '@nestjs/common';
import { Public } from '../../auth/decorators/public.decorator';
import { DonationsService } from './donations.service';
import { CreatePublicP2PDonationDto } from './dto/create-public-p2p-donation.dto';

@Controller('p2p')
export class PublicDonationsController {
  constructor(private readonly donationsService: DonationsService) {}

  @Public()
  @Post(':slug/donations')
  create(@Param('slug') slug: string, @Body() dto: CreatePublicP2PDonationDto) {
    return this.donationsService.createPublicP2PDonation(slug, dto);
  }
}
