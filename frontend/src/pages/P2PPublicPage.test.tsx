import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import client from '../api/client';
import { formatCLP } from '../lib/admin';
import { PAYMENTS_DISABLED_MESSAGE } from '../lib/payments';
import P2PPublicPage from './P2PPublicPage';

vi.mock('../api/client', () => ({
  default: {
    get: vi.fn(),
  },
}));

// Payload mínimo exacto del contrato público de GET /api/p2p/:slug:
// sin IDs internos, sin email y sin datos de socios ni de donantes.
const publicPayload = {
  title: 'Reto de Camila',
  currentAmount: 25000,
  personalGoal: 100000,
  percentRaised: 25,
  daysLeft: 12,
  organization: { name: 'Fundación Impacta', logo: null },
  campaign: {
    name: 'Protege el bosque nativo',
    description: 'Recaudación para restaurar bosque nativo en la zona sur.',
    endDate: '2027-01-31T00:00:00.000Z',
  },
  donations: [
    { amount: 5000, createdAt: '2026-12-20T12:00:00.000Z' },
    { amount: 20000, createdAt: '2026-12-21T15:30:00.000Z' },
  ],
};

function mockPublicApi(payload: typeof publicPayload, paymentsEnabled: boolean) {
  vi.mocked(client.get).mockImplementation(async (url: string) => {
    if (url.endsWith('/payments')) {
      return { data: { enabled: paymentsEnabled } } as never;
    }
    return { data: payload } as never;
  });
}

function renderPublicPage(payload: typeof publicPayload, paymentsEnabled = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  mockPublicApi(payload, paymentsEnabled);

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/p2p/reto-de-camila']}>
        <Routes>
          <Route path="/p2p/:slug" element={<P2PPublicPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('P2PPublicPage', () => {
  beforeEach(() => {
    vi.mocked(client.get).mockReset();
  });

  it('renders the minimal public contract payload without member or donor data', async () => {
    const { container } = renderPublicPage(publicPayload);

    expect(await screen.findByRole('heading', { level: 1, name: 'Reto de Camila' })).toBeInTheDocument();
    expect(client.get).toHaveBeenCalledWith('/p2p/reto-de-camila');
    expect(client.get).toHaveBeenCalledWith('/p2p/reto-de-camila/payments');
    expect(await screen.findByText(PAYMENTS_DISABLED_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText('Donar en línea')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /donar|pagar/i })).not.toBeInTheDocument();
    expect(container.querySelector('a[href*="/pay"]')).toBeNull();
    expect(screen.getByText('Fundación Impacta', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Protege el bosque nativo')).toBeInTheDocument();
    expect(screen.getByText(/te invita a apoyar/i)).toBeInTheDocument();
    expect(screen.getByText(publicPayload.campaign.description)).toBeInTheDocument();
    expect(screen.getByText(formatCLP(publicPayload.currentAmount))).toBeInTheDocument();
    expect(screen.getByText(formatCLP(publicPayload.personalGoal))).toBeInTheDocument();

    const progressbar = screen.getByRole('progressbar', { name: 'Avance de la meta personal' });
    expect(progressbar).toHaveAttribute('aria-valuemin', '0');
    expect(progressbar).toHaveAttribute('aria-valuemax', '100');
    expect(progressbar).toHaveAttribute('aria-valuenow', '25');

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(screen.getAllByText('Aporte a la campaña')).toHaveLength(2);
    expect(screen.getByText(formatCLP(5000))).toBeInTheDocument();
    expect(screen.getByText(formatCLP(20000))).toBeInTheDocument();
    expect(screen.queryByText(/Aporte anónimo/i)).not.toBeInTheDocument();

    const text = container.textContent ?? '';
    expect(text).not.toContain('undefined');
    expect(text).not.toContain('NaN');
  });

  it('shows the donation form only when the server reports payments enabled', async () => {
    renderPublicPage(publicPayload, true);

    expect(await screen.findByRole('heading', { level: 1, name: 'Reto de Camila' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Donar en línea' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Donar con Mercado Pago' })).toBeInTheDocument();
    expect(screen.queryByText(PAYMENTS_DISABLED_MESSAGE)).not.toBeInTheDocument();
  });

  it('shows an honest empty state when there are no public donations', async () => {
    renderPublicPage({ ...publicPayload, donations: [] });

    expect(await screen.findByRole('heading', { level: 1, name: 'Reto de Camila' })).toBeInTheDocument();
    expect(
      screen.getByText('Aún no hay aportes registrados. Puedes ser la primera persona en apoyar.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Listado de aportes recientes' })).not.toBeInTheDocument();
  });

  it('shows the public error state when the page is unavailable', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.mocked(client.get).mockRejectedValue(new Error('404'));

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/p2p/no-existe']}>
          <Routes>
            <Route path="/p2p/:slug" element={<P2PPublicPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Página no disponible' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
