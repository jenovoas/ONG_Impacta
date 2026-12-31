import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import client from '../api/client';
import { P2PDonationForm } from './P2PDonationForm';

vi.mock('../api/client', () => ({
  default: {
    post: vi.fn(),
  },
}));

describe('P2PDonationForm', () => {
  beforeEach(() => {
    vi.mocked(client.post).mockReset();
  });

  it('rechaza monto no entero sin llamar al backend', async () => {
    const user = userEvent.setup();
    render(<P2PDonationForm slug="reto" />);

    await user.type(screen.getByLabelText('Monto a donar (CLP)'), '1000.5');
    await user.click(screen.getByRole('button', { name: 'Donar con Mercado Pago' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Ingresa un monto entero en CLP mayor que cero.');
    expect(client.post).not.toHaveBeenCalled();
  });

  it('muestra error seguro si el backend no entrega URL de cobro válida', async () => {
    const user = userEvent.setup();
    vi.mocked(client.post).mockResolvedValue({ data: { id: 'd-1' } });
    render(<P2PDonationForm slug="reto" />);

    await user.type(screen.getByLabelText('Monto a donar (CLP)'), '5000');
    await user.click(screen.getByRole('button', { name: 'Donar con Mercado Pago' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos iniciar el pago en línea por un problema técnico. Intenta más tarde o contáctanos.',
    );
    expect(client.post).toHaveBeenCalledWith('/p2p/reto/donations', { amount: 5000 });
  });
});
