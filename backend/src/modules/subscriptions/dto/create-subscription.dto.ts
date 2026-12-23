import { IsIn, IsNumber, IsOptional, IsUUID, Min } from 'class-validator';

export const SUBSCRIPTION_FREQUENCIES = [
  'MONTHLY',
  'QUARTERLY',
  'ANNUAL',
] as const;
export type SubscriptionFrequency = (typeof SUBSCRIPTION_FREQUENCIES)[number];

export const SUBSCRIPTION_STATUSES = ['ACTIVE', 'PAUSED', 'CANCELLED'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export class CreateSubscriptionDto {
  @IsIn(SUBSCRIPTION_FREQUENCIES)
  frequency: SubscriptionFrequency;

  @IsNumber()
  @Min(1)
  amount: number;

  @IsOptional()
  @IsUUID()
  campaignId?: string;
}
