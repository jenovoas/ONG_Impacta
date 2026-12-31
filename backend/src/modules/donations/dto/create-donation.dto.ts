import {
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateDonationDto {
  @IsNumber()
  @Min(1)
  @IsNotEmpty()
  amount: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsEmail()
  @IsOptional()
  @MaxLength(254)
  payerEmail?: string;

  @IsUUID()
  @IsOptional()
  memberId?: string;

  @IsUUID()
  @IsOptional()
  campaignId?: string;

  @IsString()
  @IsOptional()
  sourceType?: 'DIRECT' | 'P2P' | 'SUBSCRIPTION';

  @IsUUID()
  @IsOptional()
  p2pPageId?: string;
}
