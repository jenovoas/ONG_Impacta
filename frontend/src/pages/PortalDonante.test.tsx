import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import client from '../api/client';
import { useAuthStore } from '../store/auth.store';
import { PortalDonante } from './PortalDonante';

const renderPortal = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PortalDonante />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

const setSession = () => {
  useAuthStore.setState({
    user: {
      id: 'user-1',
      email: 'donante@org.cl',
      role: 'USER',
      organizationId: 'org-1',
    },
    accessToken: 'token',
    refreshToken: 'refresh',
  });
};

const subscription = {
  id: 'sub-1',
  frequency: 'MONTHLY',
  amount: 10000,
  status: 'ACTIVE',
  nextChargeAt: '2026-02-01T12:00:00.000Z',
  campaign: { id: 'camp-1', name: 'Campana Verde', status: 'ACTIVE' },
  donations: [{ id: 'don-1', status: 'SUCCEEDED', amount: 10000, captureId: null, createdAt: '2026-01-01T12:00:00.000Z' }],
};

describe('PortalDonante', () => {
  afterEach(() => {
    useAuthStore.getState().clearAuth();
    vi.restoreAllMocks();
  });

  it('shows loading state while fetching subscriptions', () => {
    vi.spyOn(client, 'get').mockReturnValue(new Promise(() => {}));
    setSession();
    renderPortal();
    expect(screen.getByText('Cargando suscripciones...')).toBeInTheDocument();
  });

  it('lists the authenticated donor subscriptions with frequency, amount, status and campaign', async () => {
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.resolve({ data: [subscription] });
      }
      return Promise.resolve({ data: [] });
    });
    setSession();
    renderPortal();

    expect(await screen.findByText('Campana Verde')).toBeInTheDocument();
    expect(screen.getByText('Suscripciones')).toBeInTheDocument();
    expect(screen.getByText('$10.000 /mes')).toBeInTheDocument();
    expect(screen.getByText('Activa')).toBeInTheDocument();
    expect(screen.getByText('Próximo cargo 1 de febrero de 2026')).toBeInTheDocument();
    expect(screen.getByText('1 donación · última $10.000')).toBeInTheDocument();
  });

  it('shows empty state when the donor has no subscriptions', async () => {
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });
    setSession();
    renderPortal();

    expect(
      await screen.findByText('Aún no tienes suscripciones recurrentes.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Cuando actives una suscripción recurrente aparecerá aquí.'),
    ).toBeInTheDocument();
  });

  it('pauses an active subscription via PATCH /subscriptions/:id', async () => {
    const patch = vi
      .spyOn(client, 'patch')
      .mockResolvedValue({ data: { ...subscription, status: 'PAUSED' } });
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.resolve({ data: [subscription] });
      }
      return Promise.resolve({ data: [] });
    });
    setSession();
    renderPortal();

    fireEvent.click(await screen.findByRole('button', { name: 'Pausar' }));

    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith('/subscriptions/sub-1', { status: 'PAUSED' });
    });
    expect(screen.getByText(/Suscripción pausada\./)).toBeInTheDocument();
  });

  it('resumes a paused subscription via PATCH /subscriptions/:id', async () => {
    const paused = { ...subscription, status: 'PAUSED' };
    const patch = vi
      .spyOn(client, 'patch')
      .mockResolvedValue({ data: { ...subscription, status: 'ACTIVE' } });
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.resolve({ data: [paused] });
      }
      return Promise.resolve({ data: [] });
    });
    setSession();
    renderPortal();

    fireEvent.click(await screen.findByRole('button', { name: 'Reanudar' }));

    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith('/subscriptions/sub-1', { status: 'ACTIVE' });
    });
    expect(screen.getByText(/Suscripción reanudada\./)).toBeInTheDocument();
  });

  it('cancels a subscription with confirmation via PATCH /subscriptions/:id', async () => {
    const patch = vi
      .spyOn(client, 'patch')
      .mockResolvedValue({ data: { ...subscription, status: 'CANCELLED' } });
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.resolve({ data: [subscription] });
      }
      return Promise.resolve({ data: [] });
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    setSession();
    renderPortal();

    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar suscripción' }));

    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith('/subscriptions/sub-1', { status: 'CANCELLED' });
    });
    expect(screen.getByText(/Suscripción cancelada\./)).toBeInTheDocument();
  });

  it('does not cancel when confirmation is dismissed', async () => {
    const patch = vi.spyOn(client, 'patch');
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.resolve({ data: [subscription] });
      }
      return Promise.resolve({ data: [] });
    });
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    setSession();
    renderPortal();

    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar suscripción' }));

    expect(patch).not.toHaveBeenCalled();
  });

  it('shows a friendly error when the subscriptions request fails', async () => {
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.reject({
          response: { status: 500, data: { message: 'Error del servidor' } },
        });
      }
      return Promise.resolve({ data: [] });
    });
    setSession();
    renderPortal();

    expect(
      await screen.findByText('No pudimos cargar tus suscripciones.'),
    ).toBeInTheDocument();
  });

  it('marks one-off donations as puntual in the donations list', async () => {
    vi.spyOn(client, 'get').mockImplementation((url: string) => {
      if (url === '/subscriptions/me') {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({
        data: [
          {
            id: 'don-1',
            amount: 5000,
            status: 'SUCCEEDED',
            recurringStatus: null,
            subscriptionId: null,
            campaign: { name: 'Aporte Único' },
            createdAt: '2026-01-01T12:00:00.000Z',
          },
        ],
      });
    });
    setSession();
    renderPortal();

    expect(await screen.findByText('Puntual')).toBeInTheDocument();
  });
});