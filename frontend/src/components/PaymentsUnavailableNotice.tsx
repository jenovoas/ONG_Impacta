import React from 'react';
import { PAYMENTS_DISABLED_MESSAGE, PAYMENTS_ENABLED } from '../lib/payments';

export interface PaymentsUnavailableNoticeProps {
  enabled?: boolean;
  className?: string;
}

export const PaymentsUnavailableNotice: React.FC<PaymentsUnavailableNoticeProps> = ({
  enabled = PAYMENTS_ENABLED,
  className = 'rounded-2xl border border-white/8 bg-surface-container-high p-4 text-sm text-on-surface-variant',
}) => {
  if (enabled) return null;
  return <p className={className}>{PAYMENTS_DISABLED_MESSAGE}</p>;
};
