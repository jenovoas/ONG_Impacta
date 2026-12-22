import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  HandHeart,
  Repeat,
  Search,
  XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import client from '../api/client';
import { TransitionLink } from '../components/TransitionLink';
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  type BadgeTone,
} from '../components/ui/Primitives';
import {
  donationStatusLabel,
  formatCLP,
  formatDate,
  isRecurringDonation,
  recurringStatusLabel,
  sourceTypeLabel,
  type DonationForAdmin,
} from '../lib/admin';

const STATUS_FILTERS = ['ALL', 'SUCCEEDED', 'PENDING', 'FAILED'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

const statusConfig: Record<string, { icon: LucideIcon; tone: BadgeTone }> = {
  SUCCEEDED: { icon: CheckCircle2, tone: 'success' },
  PENDING: { icon: Clock, tone: 'warning' },
  FAILED: { icon: XCircle, tone: 'danger' },
};

const StatusBadge = ({ status }: { status: string }) => {
  const config = statusConfig[status] ?? { icon: Clock, tone: 'neutral' as BadgeTone };
  const Icon = config.icon;
  return (
    <Badge tone={config.tone} icon={Icon}>
      {donationStatusLabel(status)}
    </Badge>
  );
};

export const Donations: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status');
  const statusFilter: StatusFilter = STATUS_FILTERS.includes(rawStatus as StatusFilter)
    ? (rawStatus as StatusFilter)
    : 'ALL';
  const tab = searchParams.get('tab') === 'recurring' ? 'recurring' : 'all';
  const [search, setSearch] = useState('');

  const { data: donations = [], isLoading, isError, refetch, isFetching } = useQuery<DonationForAdmin[]>({
    queryKey: ['donations'],
    queryFn: async () => {
      const { data } = await client.get<DonationForAdmin[]>('/donations');
      return Array.isArray(data) ? data : [];
    },
  });

  const updateParams = (mutate: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams);
    mutate(next);
    setSearchParams(next, { replace: true });
  };

  const setStatusFilter = (status: StatusFilter) => {
    updateParams((next) => {
      if (status === 'ALL') next.delete('status');
      else next.set('status', status);
    });
  };

  const setTab = (nextTab: 'all' | 'recurring') => {
    updateParams((next) => {
      if (nextTab === 'all') next.delete('tab');
      else next.set('tab', 'recurring');
    });
  };

  const normalizedSearch = search.trim().toLowerCase();
  const filteredDonations = donations.filter((donation) => {
    if (tab === 'recurring' && !isRecurringDonation(donation)) return false;
    if (statusFilter !== 'ALL' && donation.status !== statusFilter) return false;
    if (!normalizedSearch) return true;
    const donorName = donation.member ? `${donation.member.firstName} ${donation.member.lastName}` : 'Donante anónimo';
    return `${donorName} ${donation.member?.email ?? ''} ${donation.id} ${donation.campaign?.name ?? ''}`
      .toLowerCase()
      .includes(normalizedSearch);
  });

  const handleExportCsv = () => {
    const rows = filteredDonations.map((donation) => {
      const donor = donation.member ? `${donation.member.firstName} ${donation.member.lastName}` : 'Donante anónimo';
      const email = donation.member?.email || '';
      const campaign = donation.campaign?.name || 'Aporte general';
      return [
        donation.id,
        donor,
        email,
        Number(donation.amount).toString(),
        donation.status,
        donation.recurringStatus || '',
        donation.sourceType || '',
        new Date(donation.createdAt).toISOString(),
        campaign,
      ]
        .map((value) => `"${String(value).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = [
      ['id', 'donante', 'email', 'monto', 'estado', 'recurrencia', 'origen', 'fecha', 'campaña'].join(','),
      ...rows,
    ].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `donaciones-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operación"
        title="Donaciones"
        description="Consulta aportes, revisa el detalle de cada donación, descarga comprobantes y administra suscripciones recurrentes."
        accent="primary"
      >
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!filteredDonations.length}
          className="btn btn-ghost"
        >
          <Download aria-hidden="true" className="h-4 w-4" />
          Exportar CSV
        </button>
      </PageHeader>

      <section className="panel flex flex-col gap-4 rounded-2xl p-4" aria-label="Buscar y filtrar donaciones">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="search"
              aria-label="Buscar por donante, correo, campaña o identificador"
              placeholder="Buscar por donante, correo, campaña o identificador…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="field pl-11"
            />
          </div>
          <div className="flex gap-1 rounded-xl bg-surface-container-high p-1" role="group" aria-label="Tipo de donación">
            <button
              type="button"
              aria-pressed={tab === 'all'}
              onClick={() => setTab('all')}
              className={`min-h-11 flex-1 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors lg:flex-none ${
                tab === 'all' ? 'bg-surface-bright text-white' : 'text-on-surface-variant hover:text-white'
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              aria-pressed={tab === 'recurring'}
              onClick={() => setTab('recurring')}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors lg:flex-none ${
                tab === 'recurring' ? 'bg-surface-bright text-white' : 'text-on-surface-variant hover:text-white'
              }`}
            >
              <Repeat aria-hidden="true" className="h-3.5 w-3.5" />
              Recurrentes
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface-container-high p-1" role="group" aria-label="Filtrar por estado">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                className={`min-h-11 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                  statusFilter === status ? 'bg-surface-bright text-white' : 'text-on-surface-variant hover:text-white'
                }`}
              >
                {status === 'ALL' ? 'Todos los estados' : donationStatusLabel(status)}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 text-sm text-on-surface-variant sm:justify-end">
            <span aria-live="polite">
              {isFetching && !isLoading
                ? 'Actualizando…'
                : `${filteredDonations.length} ${filteredDonations.length === 1 ? 'donación' : 'donaciones'}`}
            </span>
            <button type="button" onClick={() => void refetch()} className="btn btn-ghost min-h-11 px-3 py-2 text-xs">
              Actualizar
            </button>
          </div>
        </div>
      </section>

      {tab === 'recurring' && (
        <p className="rounded-xl border border-primary/20 bg-primary/[0.06] px-4 py-3 text-sm leading-relaxed text-on-surface-variant">
          Abre una donación recurrente para pausar, cancelar o reactivar su suscripción mediante{' '}
          <code className="text-[#d5dce4]">PATCH /donations/recurring/:id</code>.
        </p>
      )}

      <section aria-label="Listado de donaciones">
        {isLoading ? (
          <div className="panel rounded-2xl">
            <LoadingState label="Cargando donaciones…" />
          </div>
        ) : isError ? (
          <ErrorState message="No pudimos cargar las donaciones. Vuelve a intentarlo." onRetry={() => void refetch()} />
        ) : filteredDonations.length === 0 ? (
          <EmptyState
            icon={HandHeart}
            title={
              donations.length
                ? 'No encontramos donaciones con esos filtros'
                : tab === 'recurring'
                  ? 'Aún no hay donaciones recurrentes'
                  : 'Aún no hay donaciones'
            }
            description={
              donations.length
                ? 'Prueba otra búsqueda o cambia los filtros de estado.'
                : tab === 'recurring'
                  ? 'Cuando una donación tenga una suscripción recurrente asociada aparecerá en esta vista.'
                  : 'Los aportes registrados para tu organización aparecerán aquí.'
            }
            tone="primary"
          />
        ) : (
          <>
            <div className="panel hidden overflow-hidden rounded-2xl md:block">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left">
                  <caption className="sr-only">Donaciones registradas en la organización</caption>
                  <thead className="border-b border-white/8 bg-surface-container-high/70 text-xs font-medium text-on-surface-variant">
                    <tr>
                      <th scope="col" className="px-5 py-4 sm:px-6">Donante</th>
                      <th scope="col" className="px-5 py-4 sm:px-6">Monto</th>
                      <th scope="col" className="px-5 py-4 sm:px-6">Estado</th>
                      <th scope="col" className="px-5 py-4 sm:px-6">Origen</th>
                      <th scope="col" className="px-5 py-4 sm:px-6">Fecha</th>
                      <th scope="col" className="px-5 py-4 text-right sm:px-6">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredDonations.map((donation) => {
                      const name = donation.member ? `${donation.member.firstName} ${donation.member.lastName}` : 'Donante anónimo';
                      const recurring = isRecurringDonation(donation);
                      return (
                        <tr key={donation.id} className="transition-colors hover:bg-white/[0.03]">
                          <td className="px-5 py-4 sm:px-6">
                            <p className="font-medium text-white">{name}</p>
                            <p className="mt-1 break-all text-xs text-on-surface-variant">{donation.member?.email || 'Sin correo asociado'}</p>
                          </td>
                          <td className="px-5 py-4 font-semibold tabular-nums text-white sm:px-6">{formatCLP(donation.amount)}</td>
                          <td className="px-5 py-4 sm:px-6">
                            <div className="flex flex-col items-start gap-1.5">
                              <StatusBadge status={donation.status} />
                              {recurring && (
                                <Badge tone="info" icon={Repeat}>
                                  {recurringStatusLabel(donation.recurringStatus)}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-sm text-on-surface-variant sm:px-6">
                            <p>{sourceTypeLabel(donation.sourceType)}</p>
                            <p className="mt-1 max-w-48 truncate text-xs">{donation.campaign?.name || 'Aporte general'}</p>
                          </td>
                          <td className="px-5 py-4 text-sm text-on-surface-variant sm:px-6">
                            <span className="inline-flex items-center gap-2">
                              <Calendar aria-hidden="true" className="h-4 w-4 shrink-0" />
                              {formatDate(donation.createdAt)}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right sm:px-6">
                            <TransitionLink
                              to={`/dashboard/donations/${donation.id}`}
                              direction="forward"
                              className="inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-semibold text-primary-fixed-dim transition-colors hover:bg-white/[0.06] hover:text-white"
                            >
                              Ver detalle
                            </TransitionLink>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="space-y-3 md:hidden">
              {filteredDonations.map((donation) => {
                const name = donation.member ? `${donation.member.firstName} ${donation.member.lastName}` : 'Donante anónimo';
                const recurring = isRecurringDonation(donation);
                return (
                  <li key={donation.id} className="panel rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{name}</p>
                        <p className="mt-1 break-all text-xs text-on-surface-variant">{donation.member?.email || 'Sin correo asociado'}</p>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums text-white">{formatCLP(donation.amount)}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <StatusBadge status={donation.status} />
                      {recurring && (
                        <Badge tone="info" icon={Repeat}>
                          {recurringStatusLabel(donation.recurringStatus)}
                        </Badge>
                      )}
                    </div>
                    <dl className="mt-3 space-y-1.5 text-xs text-on-surface-variant">
                      <div className="flex justify-between gap-3">
                        <dt>Origen</dt>
                        <dd className="text-right text-[#d5dce4]">{sourceTypeLabel(donation.sourceType)}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>Campaña</dt>
                        <dd className="max-w-[60%] truncate text-right text-[#d5dce4]">{donation.campaign?.name || 'Aporte general'}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>Fecha</dt>
                        <dd className="text-right text-[#d5dce4]">{formatDate(donation.createdAt)}</dd>
                      </div>
                    </dl>
                    <TransitionLink
                      to={`/dashboard/donations/${donation.id}`}
                      direction="forward"
                      className="btn btn-ghost mt-4 w-full"
                    >
                      Ver detalle
                    </TransitionLink>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
};
