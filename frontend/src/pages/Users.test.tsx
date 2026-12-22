import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import client from '../api/client';
import { ToastProvider } from '../components/ui/Toast';
import { useAuthStore } from '../store/auth.store';
import { Users } from './Users';

const renderUsers = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>
          <Users />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
};

const setSession = (role: string) => {
  useAuthStore.setState({
    user: {
      id: 'user-1',
      email: 'sesion@org.cl',
      role,
      organizationId: 'org-1',
    },
    accessToken: 'token',
    refreshToken: 'refresh',
  });
};

const forbiddenError = (message: string) =>
  Object.assign(new Error('Request failed with status code 403'), {
    isAxiosError: true,
    response: {
      status: 403,
      data: { message, error: 'Forbidden', statusCode: 403 },
    },
  });

afterEach(() => {
  useAuthStore.getState().clearAuth();
});

describe('Users role hierarchy and 403 handling', () => {
  it('offers ADMIN only strictly inferior roles when creating a user', async () => {
    setSession('ADMIN');
    vi.spyOn(client, 'get').mockResolvedValue({ data: [] } as never);

    renderUsers();

    fireEvent.click(await screen.findByRole('button', { name: /nuevo usuario/i }));
    const dialog = screen.getByRole('dialog', { name: 'Crear usuario' });
    const roleSelect = within(dialog).getByLabelText('Rol inicial');

    const optionLabels = within(roleSelect)
      .getAllByRole('option')
      .map((option) => option.textContent);

    expect(optionLabels).toEqual(['Operador', 'Miembro', 'Lector']);
    expect(optionLabels).not.toContain('Administrador');
    expect(optionLabels).not.toContain('Superadministrador');
  });

  it('shows no misleading create controls when the current role has no assignable roles', async () => {
    setSession('MEMBER');
    vi.spyOn(client, 'get').mockResolvedValue({ data: [] } as never);

    renderUsers();

    expect(await screen.findByText(/Tu rol no permite crear ni asignar usuarios/i)).toBeInTheDocument();
    expect(screen.getByText(/Solo un superadministrador o un administrador pueden gestionar cuentas/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /nuevo usuario/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /crear usuario/i })).not.toBeInTheDocument();
  });

  it('renders a clear actionable message when listing users returns 403', async () => {
    setSession('ADMIN');
    vi.spyOn(client, 'get').mockRejectedValue(forbiddenError('Acceso cross-tenant denegado'));

    renderUsers();

    expect(
      await screen.findByText(/La organización solicitada no coincide con la organización de tu sesión/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/no se permiten accesos entre organizaciones/i)).toBeInTheDocument();
  });

  it('renders a clear role-specific message when creating a user returns 403', async () => {
    setSession('ADMIN');
    vi.spyOn(client, 'get').mockResolvedValue({ data: [] } as never);
    vi.spyOn(client, 'post').mockRejectedValue(forbiddenError('No puedes asignar ese rol'));

    renderUsers();

    fireEvent.click(await screen.findByRole('button', { name: /nuevo usuario/i }));
    const dialog = screen.getByRole('dialog', { name: 'Crear usuario' });
    fireEvent.change(within(dialog).getByLabelText('Correo electrónico'), {
      target: { value: 'nuevo@org.cl' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /crear usuario/i }));

    await waitFor(() => {
      expect(
        within(dialog).getByText(/No tienes permisos suficientes para asignar ese rol/i),
      ).toBeInTheDocument();
    });
    expect(
      within(dialog).getByText(/Tu rol actual solo permite asignar roles inferiores al tuyo/i),
    ).toBeInTheDocument();
  });
});
