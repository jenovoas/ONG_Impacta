import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateP2PPageDto {
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  title?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  memberId?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  personalGoal?: number | null;

  @IsOptional()
  @IsEnum(['ACTIVE', 'CANCELLED'])
  status?: 'ACTIVE' | 'CANCELLED';
}
