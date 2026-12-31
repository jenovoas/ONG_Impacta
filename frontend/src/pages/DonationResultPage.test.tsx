import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import client from '../api/client';
import DonationResultPage from './DonationResultPage';

vi.mock('../api/client', () => ({
  default: {
    get: vi.fn(),
  },
}));

function renderAt(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/pago/resultado" element={<DonationResultPage />} />
          <Route path="/pago/resultado/:donationId/:signature" element={<DonationResultPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('DonationResultPage', () => {
  beforeEach(() => {
    vi.mocked(client.get).mockReset();
  });

  it('muestra éxito solo cuando el backend confirma SUCCEEDED', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: { id: 'd-1', status: 'SUCCEEDED' } });
    renderAt('/pago/resultado/d-1/' + 'a'.repeat(64));

    expect(await screen.findByRole('heading', { name: '¡Gracias por tu donación!' })).toBeInTheDocument();
    expect(client.get).toHaveBeenCalledWith(`/donations/mercadopago/status/d-1/${'a'.repeat(64)}`);
  });

  it('muestra pendiente con el mensaje honesto', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: { id: 'd-1', status: 'PENDING' } });
    renderAt('/pago/resultado/d-1/' + 'a'.repeat(64));

    expect(await screen.findByRole('heading', { name: 'Pago en proceso' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Estamos confirmando tu pago con Mercado Pago. Mercado Pago todavía está procesando tu pago. Vuelve a abrir esta página más tarde para ver el resultado.',
      ),
    ).toBeInTheDocument();
  });

  it('muestra fallo sin prometer cobro cuando el backend informa FAILED', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: { id: 'd-1', status: 'FAILED' } });
    renderAt('/pago/resultado/d-1/' + 'a'.repeat(64));

    expect(await screen.findByRole('heading', { name: 'No pudimos confirmar tu pago' })).toBeInTheDocument();
    expect(
      screen.getByText('No pudimos confirmar tu pago. Mercado Pago no aprobó el pago. Puedes intentarlo nuevamente.'),
    ).toBeInTheDocument();
  });

  it('sin parámetros firmados muestra error sin consultar estado', () => {
    renderAt('/pago/resultado');

    expect(screen.getByRole('heading', { name: 'No pudimos verificar tu pago' })).toBeInTheDocument();
    expect(client.get).not.toHaveBeenCalled();
  });

  it('firma rechazada por backend muestra error controlado', async () => {
    vi.mocked(client.get).mockRejectedValue(new Error('401'));
    renderAt('/pago/resultado/d-1/' + 'f'.repeat(64));

    expect(await screen.findByRole('heading', { name: 'No pudimos verificar tu pago' })).toBeInTheDocument();
  });
});
