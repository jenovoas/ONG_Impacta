import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PaymentsUnavailableNotice } from './PaymentsUnavailableNotice';
import { PAYMENTS_DISABLED_MESSAGE, PAYMENTS_ENABLED } from '../lib/payments';

describe('PaymentsUnavailableNotice', () => {
  it('keeps payments disabled by default and shows the campaign message', () => {
    expect(PAYMENTS_ENABLED).toBe(false);
    render(<PaymentsUnavailableNotice />);

    expect(screen.getByText(PAYMENTS_DISABLED_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders nothing when payments are explicitly enabled', () => {
    const { container } = render(<PaymentsUnavailableNotice enabled />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(PAYMENTS_DISABLED_MESSAGE)).not.toBeInTheDocument();
  });
});
