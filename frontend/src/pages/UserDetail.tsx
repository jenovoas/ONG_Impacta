import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Check, KeyRound, Loader2, ShieldCheck, ToggleLeft, UserRound } from 'lucide-react';
import client from '../api/client';
import { TransitionLink } from '../components/TransitionLink';
import { Badge, ErrorState, InfoNotice, LoadingState, PageHeader, type BadgeTone } from '../components/ui/Primitives';
import { formatDateTime, getApiErrorMessage, roleLabel } from '../lib/admin';
import { canAssignRole, canManageUser, getAssignableRoles } from '../lib/roles';
import { useAuthStore } from '../store/auth.store';
import { useToast } from '../lib/toast';

type UserRecord = {
  id: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
};

const roleTone = (role: string): BadgeTone => {
  if (role === 'SUPERADMIN') return 'warning';
  if (role === 'ADMIN') return 'info';
  return 'neutral';
};

export const UserDetail: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const currentUser = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const userQuery = useQuery<UserRecord | null>({
    queryKey: ['user', userId],
    queryFn: async () => (await client.get<UserRecord | null>(`/users/${userId}`)).data,
    enabled: Boolean(userId),
  });

  const roleMutation = useMutation({
    mutationFn: async (role: string) => {
      const { data } = await client.patch<UserRecord>(`/users/${userId}`, { role });
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['user', userId] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      showToast('Rol actualizado correctamente.');
    },
  });

  if (userQuery.isLoading) {
    return <LoadingState label="Cargando usuario…" />;
  }

  if (userQuery.isError) {
    return (
      <div className="space-y-6">
        <TransitionLink
          to="/dashboard/users"
          direction="back"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim hover:text-white"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Volver a usuarios
        </TransitionLink>
        <ErrorState
          message={getApiErrorMessage(userQuery.error, 'No pudimos cargar el usuario.')}
          onRetry={() => void userQuery.refetch()}
        />
      </div>
    );
  }

  if (!userQuery.data) {
    return (
      <div className="space-y-6">
        <TransitionLink
          to="/dashboard/users"
          direction="back"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim hover:text-white"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Volver a usuarios
        </TransitionLink>
        <ErrorState message="No encontramos el usuario solicitado en tu organización." />
      </div>
    );
  }

  const user = userQuery.data;
  const assignableRoles = getAssignableRoles(currentUser?.role);
  const hasAssignableRoles = assignableRoles.length > 0;
  const canManageTarget = canManageUser(currentUser?.role, user.role);

  return (
    <div className="space-y-8">
      <TransitionLink
        to="/dashboard/users"
        direction="back"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Volver a usuarios
      </TransitionLink>

      <PageHeader
        eyebrow="Detalle de usuario"
        title={user.email}
        description={`${roleLabel(user.role)} · ${user.isActive ? 'Cuenta activa' : 'Cuenta inactiva'}`}
        accent="primary"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="user-identity-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary-fixed-dim">
                <UserRound aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-primary-fixed-dim">Cuenta</p>
                <h2 id="user-identity-title" className="font-headline text-xl font-semibold text-white">
                  Datos del usuario
                </h2>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone={roleTone(user.role)} icon={ShieldCheck}>
                {roleLabel(user.role)}
              </Badge>
              <Badge tone={user.isActive ? 'success' : 'neutral'}>{user.isActive ? 'Activo' : 'Inactivo'}</Badge>
            </div>
          </div>

          <dl className="mt-6 space-y-4">
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <dt className="text-xs text-on-surface-variant">Correo electrónico</dt>
              <dd className="mt-1 break-all font-medium text-white">{user.email}</dd>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
                <dt className="text-xs text-on-surface-variant">Rol</dt>
                <dd className="mt-1 font-medium text-white">{roleLabel(user.role)}</dd>
              </div>
              <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
                <dt className="text-xs text-on-surface-variant">Estado</dt>
                <dd className="mt-1 font-medium text-white">{user.isActive ? 'Activo' : 'Inactivo'}</dd>
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <dt className="text-xs text-on-surface-variant">Fecha de creación</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium text-white">
                <Calendar aria-hidden="true" className="h-4 w-4 text-on-surface-variant" />
                {formatDateTime(user.createdAt)}
              </dd>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <dt className="text-xs text-on-surface-variant">Identificador</dt>
              <dd className="mt-1 break-all font-mono text-xs text-[#d5dce4]">{user.id}</dd>
            </div>
          </dl>
        </section>

        <aside className="space-y-6">
          {!hasAssignableRoles ? (
            <InfoNotice id="user-actions-forbidden" tone="warning" title="Tu rol no permite gestionar usuarios">
              Tu rol actual{currentUser ? ` (${roleLabel(currentUser.role)})` : ''} no puede crear ni asignar roles. Solo un superadministrador o un administrador pueden modificar cuentas; solicita el cambio a una persona con ese permiso.
            </InfoNotice>
          ) : !canManageTarget ? (
            <InfoNotice id="user-actions-forbidden" tone="warning" title="No puedes modificar esta cuenta">
              El rol de esta cuenta ({roleLabel(user.role)}) es igual o superior al tuyo. Solo puedes gestionar usuarios de rango estrictamente inferior; solicita el cambio a un superadministrador.
            </InfoNotice>
          ) : (
            <>
              <InfoNotice tone="info" title="Jerarquía de roles">
                {currentUser?.role === 'ADMIN'
                  ? 'Como administrador solo puedes asignar roles inferiores: operador, miembro o lector.'
                  : 'Como superadministrador puedes asignar cualquier rol del catálogo.'}
              </InfoNotice>

              <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="user-actions-title">
                <h2 id="user-actions-title" className="font-headline text-xl font-semibold text-white">
                  Administración de la cuenta
                </h2>
                <p className="mt-1 text-sm text-on-surface-variant">
                  El cambio de rol se guarda con <code className="text-[#d5dce4]">PATCH /users/:id</code>.
                </p>

                <form
                  onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const formData = new FormData(event.currentTarget);
                    const role = String(formData.get('role') ?? '');
                    if (!role || !canAssignRole(currentUser?.role, role)) return;
                    roleMutation.mutate(role);
                  }}
                  className="mt-6 space-y-5"
                >
                  <div>
                    <label htmlFor="user-role" className="mb-2 flex items-center gap-2 text-sm font-medium text-on-surface">
                      <ShieldCheck aria-hidden="true" className="h-4 w-4 text-on-surface-variant" />
                      Cambiar rol
                    </label>
                    <select
                      id="user-role"
                      name="role"
                      defaultValue={user.role}
                      aria-describedby="user-role-help"
                      className="field"
                    >
                      {assignableRoles.map((role) => (
                        <option key={role} value={role}>
                          {roleLabel(role)}
                        </option>
                      ))}
                    </select>
                    <p id="user-role-help" className="mt-2 text-xs text-on-surface-variant">
                      Solo se muestran los roles que tu rol actual puede asignar.
                    </p>
                  </div>

                  {roleMutation.isError && (
                    <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm leading-relaxed text-[#ffd7d2]">
                      {getApiErrorMessage(roleMutation.error, 'No pudimos actualizar el rol. Inténtalo de nuevo.')}
                    </p>
                  )}

                  {roleMutation.isSuccess && (
                    <p role="status" className="rounded-xl border border-secondary/30 bg-secondary/10 px-4 py-3 text-sm leading-relaxed text-secondary">
                      Rol actualizado correctamente.
                    </p>
                  )}

                  <button type="submit" disabled={roleMutation.isPending} className="btn btn-primary w-full justify-center">
                    {roleMutation.isPending ? (
                      <>
                        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                        Guardando…
                      </>
                    ) : (
                      <>
                        <Check aria-hidden="true" className="h-4 w-4" />
                        Guardar rol
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-6 space-y-5 border-t border-white/8 pt-6">
                  <InfoNotice tone="neutral">
                    Activar/desactivar la cuenta y el cambio de contraseña siguen pendientes de PIN-122.
                  </InfoNotice>

                  <div>
                    <button
                      type="button"
                      disabled
                      aria-describedby="user-actions-pending"
                      className="btn btn-ghost w-full justify-start"
                    >
                      <ToggleLeft aria-hidden="true" className="h-4 w-4" />
                      {user.isActive ? 'Desactivar usuario' : 'Activar usuario'}
                    </button>
                    <p id="user-actions-pending" className="mt-2 text-xs text-on-surface-variant">
                      Requiere <code className="text-[#d5dce4]">PATCH /users/:id</code> con <code className="text-[#d5dce4]">{'{ isActive }'}</code>.
                    </p>
                  </div>

                  <div>
                    <button
                      type="button"
                      disabled
                      className="btn btn-ghost w-full justify-start"
                    >
                      <KeyRound aria-hidden="true" className="h-4 w-4" />
                      Cambiar contraseña
                    </button>
                    <p className="mt-2 text-xs text-on-surface-variant">
                      Requiere un endpoint de administración de contraseña en PIN-122.
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
