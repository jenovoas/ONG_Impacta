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

  it('muestra pendiente con el mensaje exacto sin texto duplicado', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: { id: 'd-1', status: 'PENDING' } });
    renderAt('/pago/resultado/d-1/' + 'a'.repeat(64));

    expect(await screen.findByRole('heading', { name: 'Pago en proceso' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Mercado Pago todavía está procesando tu pago. Vuelve a abrir esta página más tarde para ver el resultado.',
      ),
    ).toBeInTheDocument();
  });

  it('muestra rechazo con título y texto nuevos y botón principal para volver a la campaña', async () => {
    vi.mocked(client.get).mockResolvedValue({
      data: { id: 'd-1', status: 'FAILED', p2pSlug: 'reto-camila' },
    });
    renderAt('/pago/resultado/d-1/' + 'a'.repeat(64));

    expect(await screen.findByRole('heading', { name: 'Mercado Pago no aprobó el pago' })).toBeInTheDocument();
    expect(screen.getByText('Puedes intentarlo nuevamente.')).toBeInTheDocument();
    const retryLink = screen.getByRole('link', { name: 'Intentar nuevamente' });
    expect(retryLink).toHaveAttribute('href', '/p2p/reto-camila');
  });

  it('rechazo sin campaña asociada cae a inicio', async () => {
    vi.mocked(client.get).mockResolvedValue({ data: { id: 'd-1', status: 'FAILED' } });
    renderAt('/pago/resultado/d-1/' + 'a'.repeat(64));

    expect(await screen.findByRole('heading', { name: 'Mercado Pago no aprobó el pago' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/');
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
