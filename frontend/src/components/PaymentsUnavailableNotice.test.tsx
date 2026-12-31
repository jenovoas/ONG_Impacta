import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PaymentsUnavailableNotice } from './PaymentsUnavailableNotice';
import { PAYMENTS_DISABLED_MESSAGE } from '../lib/payments';

describe('PaymentsUnavailableNotice', () => {
  it('shows the campaign message without payment links', () => {
    render(<PaymentsUnavailableNotice />);

    expect(screen.getByText(PAYMENTS_DISABLED_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
