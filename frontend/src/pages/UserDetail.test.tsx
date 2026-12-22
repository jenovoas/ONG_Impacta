import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import client from '../api/client';
import { ToastProvider } from '../components/ui/Toast';
import { useAuthStore } from '../store/auth.store';
import { UserDetail } from './UserDetail';

const renderDetail = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/dashboard/users/user-target']}>
          <Routes>
            <Route path="/dashboard/users/:userId" element={<UserDetail />} />
          </Routes>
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

const targetUser = (role: string) => ({
  id: 'user-target',
  email: 'objetivo@org.cl',
  role,
  isActive: true,
  createdAt: '2026-12-01T12:00:00.000Z',
});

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

describe('UserDetail role hierarchy and 403 handling', () => {
  it('filters the role selector for an ADMIN actor and edits via PATCH', async () => {
    setSession('ADMIN');
    vi.spyOn(client, 'get').mockResolvedValue({ data: targetUser('VIEWER') } as never);
    const patchSpy = vi
      .spyOn(client, 'patch')
      .mockResolvedValue({ data: targetUser('MEMBER') } as never);

    renderDetail();

    const select = await screen.findByLabelText('Cambiar rol');
    const options = within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(options).toEqual(['Operador', 'Miembro', 'Lector']);

    fireEvent.change(select, { target: { value: 'MEMBER' } });
    fireEvent.click(screen.getByRole('button', { name: /guardar rol/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/users/user-target', { role: 'MEMBER' });
    });
    expect(await screen.findByText(/Rol actualizado correctamente/i, { selector: 'p[role="status"]' })).toBeInTheDocument();
  });

  it('hides role controls when the actor cannot manage an equal-or-higher account', async () => {
    setSession('ADMIN');
    vi.spyOn(client, 'get').mockResolvedValue({ data: targetUser('ADMIN') } as never);

    renderDetail();

    expect(await screen.findByText(/No puedes modificar esta cuenta/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Cambiar rol')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /guardar rol/i })).not.toBeInTheDocument();
  });

  it('renders a clear 403 message when role update is rejected', async () => {
    setSession('ADMIN');
    vi.spyOn(client, 'get').mockResolvedValue({ data: targetUser('VIEWER') } as never);
    vi.spyOn(client, 'patch').mockRejectedValue(
      forbiddenError('No puedes gestionar un usuario de igual o mayor privilegio'),
    );

    renderDetail();

    fireEvent.change(await screen.findByLabelText('Cambiar rol'), {
      target: { value: 'OPERATOR' },
    });
    fireEvent.click(screen.getByRole('button', { name: /guardar rol/i }));

    expect(
      await screen.findByText(/No tienes permisos suficientes para gestionar esta cuenta/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Solicita el cambio a un administrador o superadministrador/i),
    ).toBeInTheDocument();
  });

  it('renders a clear 403 message when loading the user is forbidden', async () => {
    setSession('MEMBER');
    vi.spyOn(client, 'get').mockRejectedValue(forbiddenError('Forbidden'));

    renderDetail();

    expect(
      await screen.findByText(/No tienes permisos suficientes para realizar esta acción/i),
    ).toBeInTheDocument();
  });
});
