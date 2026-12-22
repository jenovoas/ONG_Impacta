import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Check, Loader2, Plus, Search, ShieldCheck, UserCog, UserRound } from 'lucide-react';
import client from '../api/client';
import { Modal } from '../components/ui/Modal';
import { TransitionLink } from '../components/TransitionLink';
import {
  Badge,
  EmptyState,
  ErrorState,
  InfoNotice,
  LoadingState,
  PageHeader,
  type BadgeTone,
} from '../components/ui/Primitives';
import { formatDate, getApiErrorMessage, roleLabel } from '../lib/admin';
import { USER_ROLES, canAssignRole, getAssignableRoles } from '../lib/roles';
import { useAuthStore } from '../store/auth.store';
import { useToast } from '../lib/toast';

type UserRecord = {
  id: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
};

const ALL_ROLES = USER_ROLES;

const roleTone = (role: string): BadgeTone => {
  if (role === 'SUPERADMIN') return 'warning';
  if (role === 'ADMIN') return 'info';
  return 'neutral';
};

export const Users: React.FC = () => {
  const currentUser = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const { data: users = [], isLoading, isError, refetch, error } = useQuery<UserRecord[]>({
    queryKey: ['users'],
    queryFn: async () => {
      const { data } = await client.get<UserRecord[]>('/users');
      return Array.isArray(data) ? data : [];
    },
  });

  const creatableRoles = useMemo(() => getAssignableRoles(currentUser?.role), [currentUser?.role]);
  const canCreateUsers = creatableRoles.length > 0;
  const defaultRole = creatableRoles.includes('VIEWER') ? 'VIEWER' : creatableRoles[0];

  const createMutation = useMutation({
    mutationFn: async (values: { email: string; role: string }) => {
      const { data } = await client.post<UserRecord>('/users', { ...values, isActive: true });
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      setIsModalOpen(false);
      showToast('Usuario creado correctamente.');
    },
  });

  const normalizedSearch = search.trim().toLowerCase();
  const filteredUsers = users.filter((user) => {
    const matchesSearch = !normalizedSearch || `${user.email} ${user.id}`.toLowerCase().includes(normalizedSearch);
    const matchesRole = roleFilter === 'ALL' || user.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Comunidad"
        title="Usuarios"
        description="Administra las cuentas que acceden al espacio de tu organización."
        accent="primary"
      >
        {canCreateUsers && (
          <button type="button" onClick={() => setIsModalOpen(true)} className="btn btn-primary">
            <Plus aria-hidden="true" className="h-5 w-5" />
            Nuevo usuario
          </button>
        )}
      </PageHeader>

      {!canCreateUsers && (
        <InfoNotice tone="warning" title="Tu rol no permite crear ni asignar usuarios">
          Tu rol actual{currentUser ? ` (${roleLabel(currentUser.role)})` : ''} no puede crear usuarios ni asignar roles. Solo un superadministrador o un administrador pueden gestionar cuentas; solicita el alta o el cambio de rol a una persona con ese permiso.
        </InfoNotice>
      )}

      <InfoNotice title="Acciones de cuenta disponibles">
        El alta de usuarios usa <code className="text-[#d5dce4]">POST /users</code> y el cambio de rol desde el detalle usa <code className="text-[#d5dce4]">PATCH /users/:id</code>. Activar/desactivar y el cambio de contraseña siguen pendientes de PIN-122.
      </InfoNotice>

      <section className="panel flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center" aria-label="Buscar y filtrar usuarios">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
          <input
            type="search"
            aria-label="Buscar usuario por correo o identificador"
            placeholder="Buscar por correo o identificador…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="field pl-11"
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="users-role-filter" className="sr-only">
            Filtrar por rol
          </label>
          <select
            id="users-role-filter"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            className="field sm:w-52"
          >
            <option value="ALL">Todos los roles</option>
            {ALL_ROLES.map((role) => (
              <option key={role} value={role}>
                {roleLabel(role)}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => void refetch()} className="btn btn-ghost min-h-11 px-3 py-2 text-xs">
            Actualizar
          </button>
        </div>
      </section>

      {isLoading ? (
        <div className="panel-soft rounded-2xl">
          <LoadingState label="Cargando usuarios…" />
        </div>
      ) : isError ? (
        <ErrorState
          message={getApiErrorMessage(error, 'No pudimos cargar los usuarios. Vuelve a intentarlo.')}
          onRetry={() => void refetch()}
        />
      ) : filteredUsers.length === 0 ? (
        <EmptyState
          icon={UserCog}
          title={users.length ? 'No encontramos usuarios con esos filtros' : 'Aún no hay usuarios registrados'}
          description={
            users.length
              ? 'Prueba con otro correo o cambia el filtro de rol.'
              : 'Crea el primer usuario para que pueda acceder a la organización.'
          }
          tone="primary"
        >
          {!users.length && canCreateUsers && (
            <button type="button" onClick={() => setIsModalOpen(true)} className="btn btn-primary">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Crear usuario
            </button>
          )}
        </EmptyState>
      ) : (
        <>
          <div className="panel hidden overflow-hidden rounded-2xl md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left">
                <caption className="sr-only">Usuarios de la organización</caption>
                <thead className="border-b border-white/8 bg-surface-container-high/70 text-xs font-medium text-on-surface-variant">
                  <tr>
                    <th scope="col" className="px-5 py-4 sm:px-6">Correo</th>
                    <th scope="col" className="px-5 py-4 sm:px-6">Rol</th>
                    <th scope="col" className="px-5 py-4 sm:px-6">Estado</th>
                    <th scope="col" className="px-5 py-4 sm:px-6">Creación</th>
                    <th scope="col" className="px-5 py-4 text-right sm:px-6">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="px-5 py-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-fixed-dim">
                            <UserRound aria-hidden="true" className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 break-all font-medium text-white">{user.email}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 sm:px-6">
                        <Badge tone={roleTone(user.role)} icon={ShieldCheck}>
                          {roleLabel(user.role)}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 sm:px-6">
                        <Badge tone={user.isActive ? 'success' : 'neutral'}>{user.isActive ? 'Activo' : 'Inactivo'}</Badge>
                      </td>
                      <td className="px-5 py-4 text-sm text-on-surface-variant sm:px-6">
                        <span className="inline-flex items-center gap-2">
                          <Calendar aria-hidden="true" className="h-4 w-4" />
                          {formatDate(user.createdAt)}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right sm:px-6">
                        <TransitionLink
                          to={`/dashboard/users/${user.id}`}
                          direction="forward"
                          className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary-fixed-dim transition-colors hover:bg-white/[0.06] hover:text-white"
                        >
                          Ver detalle
                        </TransitionLink>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ul className="space-y-3 md:hidden">
            {filteredUsers.map((user) => (
              <li key={user.id} className="panel rounded-2xl p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-fixed-dim">
                    <UserRound aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-all font-semibold text-white">{user.email}</p>
                    <p className="mt-1 text-xs text-on-surface-variant">Creado el {formatDate(user.createdAt)}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge tone={roleTone(user.role)} icon={ShieldCheck}>
                    {roleLabel(user.role)}
                  </Badge>
                  <Badge tone={user.isActive ? 'success' : 'neutral'}>{user.isActive ? 'Activo' : 'Inactivo'}</Badge>
                </div>
                <TransitionLink to={`/dashboard/users/${user.id}`} direction="forward" className="btn btn-ghost mt-4 w-full">
                  Ver detalle
                </TransitionLink>
              </li>
            ))}
          </ul>
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            {filteredUsers.length} de {users.length} {users.length === 1 ? 'usuario' : 'usuarios'}
          </p>
        </>
      )}

      <Modal
        open={isModalOpen && canCreateUsers}
        onClose={() => {
          if (!createMutation.isPending) setIsModalOpen(false);
        }}
        title="Crear usuario"
        description="El alta envía el correo y el rol a POST /users. Solo verás los roles que tu rol actual puede asignar."
      >
        <form
          onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            const email = String(formData.get('email') ?? '').trim();
            const role = String(formData.get('role') ?? defaultRole ?? 'VIEWER');
            if (!email || !canAssignRole(currentUser?.role, role)) return;
            createMutation.mutate({ email, role });
          }}
          className="space-y-5"
        >
          <div>
            <label htmlFor="new-user-email" className="mb-2 block text-sm font-medium text-on-surface">
              Correo electrónico
            </label>
            <input
              id="new-user-email"
              name="email"
              type="email"
              required
              autoComplete="off"
              spellCheck={false}
              className="field"
              placeholder="nombre@organizacion.cl…"
            />
          </div>
          <div>
            <label htmlFor="new-user-role" className="mb-2 block text-sm font-medium text-on-surface">
              Rol inicial
            </label>
            <select
              id="new-user-role"
              name="role"
              defaultValue={defaultRole}
              aria-describedby="new-user-role-help"
              className="field"
            >
              {creatableRoles.map((role) => (
                <option key={role} value={role}>
                  {roleLabel(role)}
                </option>
              ))}
            </select>
            <p id="new-user-role-help" className="mt-2 text-xs text-on-surface-variant">
              {currentUser?.role === 'ADMIN'
                ? 'Como administrador solo puedes asignar roles inferiores: operador, miembro o lector.'
                : 'Como superadministrador puedes asignar cualquier rol del catálogo.'}
            </p>
          </div>

          <InfoNotice tone="neutral">
            El backend creará la cuenta sin contraseña local. Las acciones de activar/desactivar y restablecer contraseña están pendientes de PIN-122.
          </InfoNotice>

          {createMutation.isError && (
            <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm leading-relaxed text-[#ffd7d2]">
              {getApiErrorMessage(createMutation.error, 'No pudimos crear el usuario. Revisa el correo e inténtalo de nuevo.')}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setIsModalOpen(false)} disabled={createMutation.isPending} className="btn btn-ghost">
              Cancelar
            </button>
            <button type="submit" disabled={createMutation.isPending} className="btn btn-primary">
              {createMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
                  Creando…
                </>
              ) : (
                <>
                  <Check aria-hidden="true" className="h-5 w-5" />
                  Crear usuario
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
