import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Max,
  Min,
} from 'class-validator';

export class CreatePublicP2PDonationDto {
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  @IsNotEmpty()
  amount: number;

  @IsString()
  @IsEmail()
  @IsOptional()
  @MaxLength(254)
  payerEmail?: string;
}
