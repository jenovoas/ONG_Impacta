import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import client from '../api/client';
import { Modal } from '../components/ui/Modal';
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from '../components/ui/Primitives';
import { formatDate, getApiErrorMessage } from '../lib/admin';
import { useToast } from '../lib/toast';

interface Member {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  rut: string | null;
  status: string;
  createdAt?: string;
}

interface MemberPage {
  items: Member[];
  meta: { page: number; totalPages: number; total: number };
}

interface NewMember {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  rut?: string;
  status?: string;
}

export const Members: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data: memberPage, isLoading, isError, refetch } = useQuery({
    queryKey: ['members', page],
    queryFn: async () => {
      const { data } = await client.get<MemberPage>('/members', { params: { page, pageSize: 20 } });
      return data;
    },
  });
  const members = memberPage?.items ?? [];

  const createMutation = useMutation({
    mutationFn: async (newMember: NewMember) => {
      const { data } = await client.post('/members', newMember);
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['org-summary'] });
      setIsModalOpen(false);
      showToast('Miembro registrado correctamente.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (member: Member) => {
      const { data } = await client.patch(`/members/${member.id}`, {
        status: member.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });
      return data;
    },
    onSuccess: (_data, member) => {
      const nextStatus = member.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      setSelectedMember((current) => (current ? { ...current, status: nextStatus } : current));
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['org-summary'] });
      showToast(nextStatus === 'ACTIVE' ? 'Miembro activado.' : 'Miembro desactivado.');
    },
  });

  const normalizedSearch = search.trim().toLowerCase();
  const filteredMembers = members.filter((member) => {
    const matchesSearch =
      !normalizedSearch ||
      `${member.firstName} ${member.lastName} ${member.email}`.toLowerCase().includes(normalizedSearch);
    const matchesStatus = statusFilter === 'ALL' || member.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Comunidad"
        title="Miembros"
        description="Gestiona las personas del directorio de tu organización con sus datos reales de contacto y estado."
        accent="secondary"
      >
        <button type="button" onClick={() => setIsModalOpen(true)} className="btn btn-secondary">
          <UserPlus aria-hidden="true" className="h-5 w-5" />
          Registrar miembro
        </button>
      </PageHeader>

      <section className="panel flex flex-col gap-3 rounded-2xl p-4 sm:flex-row" aria-label="Buscar y filtrar miembros">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
          <input
            type="search"
            placeholder="Buscar por nombre o correo…"
            value={search}
            onChange={(event) => {
              setPage(1);
              setSearch(event.target.value);
            }}
            aria-label="Buscar miembros por nombre o correo"
            className="field pl-11"
          />
        </div>

        <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface-container-high p-1" role="group" aria-label="Filtrar miembros por estado">
          {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(status);
              }}
              aria-pressed={statusFilter === status}
              className={`min-h-11 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                statusFilter === status ? 'bg-surface-bright text-white' : 'text-on-surface-variant hover:text-white'
              }`}
            >
              {status === 'ALL' ? 'Todos' : status === 'ACTIVE' ? 'Activos' : 'Inactivos'}
            </button>
          ))}
        </div>
      </section>

      {isLoading ? (
        <div className="panel-soft rounded-2xl">
          <LoadingState label="Cargando miembros…" />
        </div>
      ) : isError ? (
        <ErrorState message="No pudimos cargar el directorio. Vuelve a intentarlo." onRetry={() => void refetch()} />
      ) : filteredMembers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No encontramos miembros"
          description="Prueba con otro nombre o cambia el filtro de estado."
          tone="secondary"
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filteredMembers.map((member) => (
            <li key={member.id} className="panel flex items-start gap-4 rounded-2xl p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-base font-semibold text-secondary">
                {member.firstName?.[0]}
                {member.lastName?.[0]}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate text-lg font-semibold text-white">
                    {member.firstName} {member.lastName}
                  </h2>
                  <Badge tone={member.status === 'ACTIVE' ? 'success' : 'neutral'}>
                    {member.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}
                  </Badge>
                </div>

                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center gap-2 text-on-surface-variant">
                    <Mail aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate text-xs">{member.email}</span>
                  </div>
                  {member.phone && (
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <Phone aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      <span className="text-xs">{member.phone}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                    <ShieldCheck aria-hidden="true" className="h-4 w-4 text-secondary" />
                    {member.createdAt ? `Desde ${formatDate(member.createdAt)}` : 'Miembro del directorio'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMember(member)}
                    className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-primary-fixed-dim transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    Ver perfil
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!isLoading && !isError && memberPage && memberPage.meta.totalPages > 1 && (
        <nav aria-label="Páginas de miembros" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-container px-4 py-3 text-sm">
          <span className="text-on-surface-variant">
            Página {memberPage.meta.page} de {memberPage.meta.totalPages} · {memberPage.meta.total} miembros
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              className="btn btn-ghost min-h-11 px-3 py-2 text-xs"
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Anterior
            </button>
            <button
              type="button"
              disabled={page >= memberPage.meta.totalPages}
              onClick={() => setPage((current) => current + 1)}
              className="btn btn-ghost min-h-11 px-3 py-2 text-xs"
            >
              Siguiente
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </nav>
      )}

      <Modal
        open={isModalOpen}
        onClose={() => {
          if (!createMutation.isPending) setIsModalOpen(false);
        }}
        title="Registrar miembro"
        description="Guarda los datos reales del directorio. El RUT, si lo ingresas, debe ser válido."
      >
        <form
          onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            createMutation.mutate({
              firstName: String(formData.get('firstName') ?? '').trim(),
              lastName: String(formData.get('lastName') ?? '').trim(),
              email: String(formData.get('email') ?? '').trim(),
              phone: String(formData.get('phone') ?? '').trim() || undefined,
              rut: String(formData.get('rut') ?? '').trim() || undefined,
              status: String(formData.get('status') ?? 'ACTIVE'),
            });
          }}
          className="space-y-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="member-first-name" className="mb-2 block text-sm font-medium text-on-surface">
                Nombres
              </label>
              <input id="member-first-name" name="firstName" autoComplete="given-name" required className="field" />
            </div>
            <div>
              <label htmlFor="member-last-name" className="mb-2 block text-sm font-medium text-on-surface">
                Apellidos
              </label>
              <input id="member-last-name" name="lastName" autoComplete="family-name" required className="field" />
            </div>
          </div>
          <div>
            <label htmlFor="member-email" className="mb-2 block text-sm font-medium text-on-surface">
              Correo electrónico
            </label>
            <input id="member-email" name="email" type="email" autoComplete="email" required className="field" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="member-phone" className="mb-2 block text-sm font-medium text-on-surface">
                Teléfono <span className="text-on-surface-variant">(opcional)</span>
              </label>
              <input id="member-phone" name="phone" type="tel" autoComplete="tel" className="field" />
            </div>
            <div>
              <label htmlFor="member-rut" className="mb-2 block text-sm font-medium text-on-surface">
                RUT <span className="text-on-surface-variant">(opcional)</span>
              </label>
              <input id="member-rut" name="rut" autoComplete="off" spellCheck={false} className="field" placeholder="12.345.678-9…" />
            </div>
          </div>
          <div>
            <label htmlFor="member-status" className="mb-2 block text-sm font-medium text-on-surface">
              Estado inicial
            </label>
            <select id="member-status" name="status" defaultValue="ACTIVE" className="field">
              <option value="ACTIVE">Activo</option>
              <option value="INACTIVE">Inactivo</option>
            </select>
          </div>

          {createMutation.isError && (
            <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm leading-relaxed text-[#ffd7d2]">
              {getApiErrorMessage(createMutation.error, 'No pudimos registrar al miembro. Revisa los datos e inténtalo de nuevo.')}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setIsModalOpen(false)} disabled={createMutation.isPending} className="btn btn-ghost">
              Cancelar
            </button>
            <button type="submit" disabled={createMutation.isPending} className="btn btn-secondary">
              {createMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
                  Registrando…
                </>
              ) : (
                <>
                  <Check aria-hidden="true" className="h-5 w-5" />
                  Registrar miembro
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={selectedMember !== null}
        onClose={() => {
          if (!statusMutation.isPending) setSelectedMember(null);
        }}
        title={selectedMember ? `${selectedMember.firstName} ${selectedMember.lastName}` : ''}
        description="Perfil de miembro del directorio"
        size="sm"
      >
        {selectedMember && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Badge tone={selectedMember.status === 'ACTIVE' ? 'success' : 'neutral'}>
                {selectedMember.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}
              </Badge>
            </div>
            <dl className="space-y-4 rounded-2xl border border-white/8 bg-white/[0.03] p-5 text-sm">
              <div>
                <dt className="text-on-surface-variant">Correo</dt>
                <dd className="mt-1 break-all font-medium text-white">{selectedMember.email}</dd>
              </div>
              {selectedMember.phone && (
                <div>
                  <dt className="text-on-surface-variant">Teléfono</dt>
                  <dd className="mt-1 font-medium text-white">{selectedMember.phone}</dd>
                </div>
              )}
              {selectedMember.rut && (
                <div>
                  <dt className="text-on-surface-variant">RUT</dt>
                  <dd className="mt-1 font-medium text-white">{selectedMember.rut}</dd>
                </div>
              )}
              {selectedMember.createdAt && (
                <div>
                  <dt className="text-on-surface-variant">Registro</dt>
                  <dd className="mt-1 font-medium text-white">{formatDate(selectedMember.createdAt)}</dd>
                </div>
              )}
            </dl>

            {statusMutation.isError && (
              <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm leading-relaxed text-[#ffd7d2]">
                {getApiErrorMessage(statusMutation.error, 'No pudimos actualizar el estado del miembro.')}
              </p>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                disabled={statusMutation.isPending}
                className="btn btn-ghost"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => statusMutation.mutate(selectedMember)}
                disabled={statusMutation.isPending}
                className={selectedMember.status === 'ACTIVE' ? 'btn btn-danger' : 'btn btn-secondary'}
              >
                {statusMutation.isPending ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    Actualizando…
                  </>
                ) : selectedMember.status === 'ACTIVE' ? (
                  'Desactivar miembro'
                ) : (
                  'Activar miembro'
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
