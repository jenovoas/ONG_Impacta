import { IsIn, IsNumber, IsOptional, Min } from 'class-validator';
import {
  SUBSCRIPTION_FREQUENCIES,
  SUBSCRIPTION_STATUSES,
  type SubscriptionFrequency,
  type SubscriptionStatus,
} from './create-subscription.dto';

export class UpdateSubscriptionDto {
  @IsOptional()
  @IsIn(SUBSCRIPTION_STATUSES)
  status?: SubscriptionStatus;

  @IsOptional()
  @IsIn(SUBSCRIPTION_FREQUENCIES)
  frequency?: SubscriptionFrequency;

  @IsOptional()
  @IsNumber()
  @Min(1)
  amount?: number;
}
