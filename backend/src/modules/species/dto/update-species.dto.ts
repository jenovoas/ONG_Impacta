import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateSpeciesDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  commonName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  scientificName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  status?: string;
}
