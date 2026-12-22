import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Calendar, Check, Loader2, Plus, Target } from 'lucide-react';
import client from '../api/client';
import { Modal } from '../components/ui/Modal';
import { TransitionLink } from '../components/TransitionLink';
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProgressBar,
  type BadgeTone,
} from '../components/ui/Primitives';
import { campaignProgress, campaignStatusLabel, formatCLP, formatDate, getApiErrorMessage, type CampaignForAdmin } from '../lib/admin';
import { useToast } from '../lib/toast';

const STATUS_FILTERS = ['ALL', 'ACTIVE', 'COMPLETED', 'CANCELLED'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

const statusTone = (status: string): BadgeTone => {
  if (status === 'ACTIVE') return 'success';
  if (status === 'COMPLETED') return 'info';
  if (status === 'CANCELLED') return 'danger';
  return 'neutral';
};

const filterLabel: Record<StatusFilter, string> = {
  ALL: 'Todas',
  ACTIVE: 'Activas',
  COMPLETED: 'Completadas',
  CANCELLED: 'Canceladas',
};

export const Campaigns: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get('status');
  const statusFilter: StatusFilter = STATUS_FILTERS.includes(rawStatus as StatusFilter)
    ? (rawStatus as StatusFilter)
    : 'ALL';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const {
    data: campaigns = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery<CampaignForAdmin[]>({
    queryKey: ['campaigns', statusFilter],
    queryFn: async () => {
      const { data } = await client.get<CampaignForAdmin[]>('/campaigns', {
        params: statusFilter === 'ALL' ? undefined : { status: statusFilter },
      });
      return Array.isArray(data) ? data : [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async (newCampaign: { name: string; description?: string; goalAmount: number; endDate?: string }) => {
      const { data } = await client.post<CampaignForAdmin>('/campaigns', newCampaign);
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      void queryClient.invalidateQueries({ queryKey: ['org-summary'] });
      setIsModalOpen(false);
      showToast('Campaña creada correctamente.');
    },
  });

  const setStatusFilter = (status: StatusFilter) => {
    const next = new URLSearchParams(searchParams);
    if (status === 'ALL') next.delete('status');
    else next.set('status', status);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operación"
        title="Campañas"
        description="Crea campañas, ajusta sus metas y sigue el avance real de cada iniciativa."
        accent="tertiary"
      >
        <button type="button" onClick={() => setIsModalOpen(true)} className="btn btn-tertiary">
          <Plus aria-hidden="true" className="h-5 w-5" />
          Nueva campaña
        </button>
      </PageHeader>

      <section className="panel flex flex-col gap-3 rounded-2xl p-3 lg:flex-row lg:items-center lg:justify-between" aria-label="Filtrar campañas por estado">
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface-container-high p-1" role="group" aria-label="Estado de las campañas">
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
              {filterLabel[status]}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 px-1 text-sm text-on-surface-variant sm:justify-end">
          <span aria-live="polite">
            {isFetching && !isLoading ? 'Actualizando…' : `${campaigns.length} ${campaigns.length === 1 ? 'campaña' : 'campañas'}`}
          </span>
          <button type="button" onClick={() => void refetch()} className="btn btn-ghost min-h-11 px-3 py-2 text-xs">
            Actualizar
          </button>
        </div>
      </section>

      {isLoading ? (
        <LoadingState label="Cargando campañas…" />
      ) : isError ? (
        <ErrorState message="No pudimos cargar las campañas. Vuelve a intentarlo." onRetry={() => void refetch()} />
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={Target}
          title={statusFilter === 'ALL' ? 'Aún no hay campañas' : `No hay campañas ${filterLabel[statusFilter].toLowerCase()}`}
          description={
            statusFilter === 'ALL'
              ? 'Crea una campaña para empezar a dar seguimiento a una meta de recaudación.'
              : 'Prueba con otro estado o crea una nueva campaña.'
          }
          tone="tertiary"
        >
          {statusFilter === 'ALL' ? (
            <button type="button" onClick={() => setIsModalOpen(true)} className="btn btn-tertiary">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Crear campaña
            </button>
          ) : (
            <button type="button" onClick={() => setStatusFilter('ALL')} className="btn btn-ghost">
              Ver todas
            </button>
          )}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {campaigns.map((campaign) => {
            const goal = Number(campaign.goalAmount ?? 0);
            const progress = campaignProgress(campaign.currentAmount, campaign.goalAmount);
            return (
              <article key={campaign.id} className="panel interactive-card relative flex flex-col overflow-hidden rounded-2xl p-5 sm:p-7">
                <div className="pointer-events-none absolute -right-4 -top-4 text-tertiary/[0.07]" aria-hidden="true">
                  <Target className="h-28 w-28" />
                </div>

                <div className="relative z-10 flex flex-1 flex-col">
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="text-balance font-headline text-xl font-semibold text-white sm:text-2xl">{campaign.name}</h2>
                      <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-relaxed text-on-surface-variant">
                        {campaign.description || 'Sin descripción detallada.'}
                      </p>
                    </div>
                    <Badge tone={statusTone(campaign.status)}>{campaignStatusLabel(campaign.status)}</Badge>
                  </div>

                  <div className="mt-3 space-y-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="mb-1 text-xs text-on-surface-variant">Recaudado</p>
                        <p className="font-headline text-2xl font-semibold tabular-nums text-white">{formatCLP(campaign.currentAmount)}</p>
                      </div>
                      <div className="text-right">
                        <p className="mb-1 text-xs text-on-surface-variant">Meta {formatCLP(goal)}</p>
                        <p className="font-semibold tabular-nums text-tertiary">{progress.toFixed(0)}%</p>
                      </div>
                    </div>

                    <ProgressBar value={progress} label={`Progreso de ${campaign.name}`} tone={progress >= 100 ? 'secondary' : 'tertiary'} />

                    <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                      <Calendar aria-hidden="true" className="h-4 w-4 shrink-0" />
                      <span>{campaign.endDate ? `Hasta ${formatDate(campaign.endDate)}` : 'Sin fecha límite'}</span>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-col gap-3 border-t border-white/[0.07] pt-5 sm:flex-row">
                    <TransitionLink to={`/dashboard/campaigns/${campaign.id}`} direction="forward" className="btn btn-primary flex-1">
                      Ver detalle
                    </TransitionLink>
                    <TransitionLink to={`/dashboard/campaigns/${campaign.id}/p2p`} direction="forward" className="btn btn-ghost flex-1">
                      Página P2P
                    </TransitionLink>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={isModalOpen}
        onClose={() => {
          if (!createMutation.isPending) setIsModalOpen(false);
        }}
        title="Crear campaña"
        description="Define el nombre, la meta y la fecha límite. Todo se guarda en la API de campañas."
      >
        <form
          onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            const name = String(formData.get('name') ?? '').trim();
            const description = String(formData.get('description') ?? '').trim();
            const goalAmount = Number(formData.get('goalAmount'));
            const endDateValue = String(formData.get('endDate') ?? '');
            if (!name || !Number.isFinite(goalAmount) || goalAmount < 1) return;
            createMutation.mutate({
              name,
              ...(description ? { description } : {}),
              goalAmount,
              ...(endDateValue ? { endDate: new Date(`${endDateValue}T23:59:59`).toISOString() } : {}),
            });
          }}
          className="space-y-5"
        >
          <div>
            <label htmlFor="campaign-name" className="mb-2 block text-sm font-medium text-on-surface">
              Nombre de la campaña
            </label>
            <input
              id="campaign-name"
              name="name"
              required
              maxLength={160}
              autoComplete="off"
              className="field"
              placeholder="Ej.: Reforestación del parque…"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="campaign-goal" className="mb-2 block text-sm font-medium text-on-surface">
                Meta en pesos chilenos
              </label>
              <input
                id="campaign-goal"
                name="goalAmount"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                required
                autoComplete="off"
                className="field"
                placeholder="1000000"
              />
            </div>
            <div>
              <label htmlFor="campaign-end" className="mb-2 block text-sm font-medium text-on-surface">
                Fecha límite <span className="text-on-surface-variant">(opcional)</span>
              </label>
              <input id="campaign-end" name="endDate" type="date" autoComplete="off" className="field" />
            </div>
          </div>

          <div>
            <label htmlFor="campaign-description" className="mb-2 block text-sm font-medium text-on-surface">
              Descripción <span className="text-on-surface-variant">(opcional)</span>
            </label>
            <textarea
              id="campaign-description"
              name="description"
              rows={3}
              autoComplete="off"
              className="field resize-y"
              placeholder="Cuenta el propósito y el destino de los fondos…"
            />
          </div>

          {createMutation.isError && (
            <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
              {getApiErrorMessage(createMutation.error, 'No pudimos crear la campaña. Revisa los datos e inténtalo de nuevo.')}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={createMutation.isPending}
              className="btn btn-ghost"
            >
              Cancelar
            </button>
            <button type="submit" disabled={createMutation.isPending} className="btn btn-tertiary">
              {createMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
                  Creando…
                </>
              ) : (
                <>
                  <Check aria-hidden="true" className="h-5 w-5" />
                  Crear campaña
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
