import {
  IsString,
  IsOptional,
  IsNumber,
  Min,
  IsIn,
  IsDateString,
} from 'class-validator';

export class UpdateCampaignDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'COMPLETED', 'CANCELLED'])
  status?: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

  @IsNumber()
  @Min(0)
  @IsOptional()
  goalAmount?: number;

  @IsDateString()
  @IsOptional()
  endDate?: string;
}
