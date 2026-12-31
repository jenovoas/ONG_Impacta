import React from 'react';
import { PAYMENTS_DISABLED_MESSAGE } from '../lib/payments';

export interface PaymentsUnavailableNoticeProps {
  className?: string;
}

export const PaymentsUnavailableNotice: React.FC<PaymentsUnavailableNoticeProps> = ({
  className = 'rounded-2xl border border-white/8 bg-surface-container-high p-4 text-sm text-on-surface-variant',
}) => {
  return <p className={className}>{PAYMENTS_DISABLED_MESSAGE}</p>;
};
