import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DonationCallbackDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  gatewayRef: string;

  @IsIn(['SUCCEEDED', 'FAILED'])
  status: 'SUCCEEDED' | 'FAILED';
}
