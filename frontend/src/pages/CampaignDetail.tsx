import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Save,
  Target,
  XCircle,
} from 'lucide-react';
import client from '../api/client';
import { Modal } from '../components/ui/Modal';
import { TransitionLink } from '../components/TransitionLink';
import {
  Badge,
  ErrorState,
  InfoNotice,
  LoadingState,
  PageHeader,
  ProgressBar,
  type BadgeTone,
} from '../components/ui/Primitives';
import {
  buildP2PPageRefs,
  campaignProgress,
  campaignStatusLabel,
  formatCLP,
  formatDate,
  getApiErrorMessage,
  type CampaignForAdmin,
  type DonationForAdmin,
} from '../lib/admin';
import { useToast } from '../lib/toast';

const statusTone = (status: string): BadgeTone => {
  if (status === 'ACTIVE') return 'success';
  if (status === 'COMPLETED') return 'info';
  if (status === 'CANCELLED') return 'danger';
  return 'neutral';
};

type PendingStatusAction = 'COMPLETED' | 'CANCELLED' | 'ACTIVE' | null;

export const CampaignDetail: React.FC = () => {
  const { campaignId } = useParams<{ campaignId: string }>();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<PendingStatusAction>(null);

  const campaignQuery = useQuery<CampaignForAdmin>({
    queryKey: ['campaign', campaignId],
    queryFn: async () => (await client.get<CampaignForAdmin>(`/campaigns/${campaignId}`)).data,
    enabled: Boolean(campaignId),
  });

  const donationsQuery = useQuery<DonationForAdmin[]>({
    queryKey: ['donations', 'by-campaign', campaignId],
    queryFn: async () => {
      const { data } = await client.get<DonationForAdmin[]>('/donations');
      return Array.isArray(data) ? data.filter((donation) => donation.campaignId === campaignId) : [];
    },
    enabled: Boolean(campaignId),
  });

  const invalidateCampaign = () => {
    void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    void queryClient.invalidateQueries({ queryKey: ['campaign', campaignId] });
    void queryClient.invalidateQueries({ queryKey: ['donations'] });
    void queryClient.invalidateQueries({ queryKey: ['org-summary'] });
  };

  const updateMutation = useMutation({
    mutationFn: async (values: { name?: string; description?: string; goalAmount?: number }) => {
      const { data } = await client.patch<CampaignForAdmin>(`/campaigns/${campaignId}`, values);
      return data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['campaign', campaignId], updated);
      invalidateCampaign();
      setEditOpen(false);
      showToast('Campaña actualizada.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED') => {
      const { data } = await client.patch<CampaignForAdmin>(`/campaigns/${campaignId}`, { status });
      return data;
    },
    onSuccess: (_updated, status) => {
      invalidateCampaign();
      setPendingStatus(null);
      showToast(
        status === 'COMPLETED'
          ? 'Campaña marcada como completada.'
          : status === 'CANCELLED'
            ? 'Campaña cancelada.'
            : 'Campaña reactivada.',
      );
    },
  });

  if (campaignQuery.isLoading) {
    return <LoadingState label="Cargando campaña…" />;
  }

  if (campaignQuery.isError || !campaignQuery.data) {
    return (
      <div className="space-y-6">
        <TransitionLink to="/dashboard/campaigns" direction="back" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-primary-fixed-dim hover:text-white">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Volver a campañas
        </TransitionLink>
        <ErrorState
          message="No pudimos cargar la campaña. Revisa el enlace e inténtalo de nuevo."
          onRetry={() => void campaignQuery.refetch()}
        />
      </div>
    );
  }

  const campaign = campaignQuery.data;
  const progress = campaignProgress(campaign.currentAmount, campaign.goalAmount);
  const p2pPages = buildP2PPageRefs(donationsQuery.data ?? []);

  const actionConfig: Record<Exclude<PendingStatusAction, null>, { title: string; description: string; confirmLabel: string; tone: 'primary' | 'danger' }> = {
    COMPLETED: {
      title: 'Completar campaña',
      description: 'La campaña y sus páginas P2P pasarán a estado completado y dejarán de recibir aportes nuevos.',
      confirmLabel: 'Completar campaña',
      tone: 'primary',
    },
    CANCELLED: {
      title: 'Cancelar campaña',
      description: 'La campaña quedará cancelada. Las donaciones ya registradas se conservan.',
      confirmLabel: 'Cancelar campaña',
      tone: 'danger',
    },
    ACTIVE: {
      title: 'Reactivar campaña',
      description: 'La campaña volverá a estado activo para recibir aportes.',
      confirmLabel: 'Reactivar campaña',
      tone: 'primary',
    },
  };

  return (
    <div className="space-y-8">
      <TransitionLink
        to="/dashboard/campaigns"
        direction="back"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Volver a campañas
      </TransitionLink>

      <PageHeader
        eyebrow="Detalle de campaña"
        title={campaign.name}
        description={campaign.description || 'Sin descripción detallada.'}
        accent="tertiary"
      >
        <button type="button" onClick={() => setEditOpen(true)} className="btn btn-ghost">
          <Pencil aria-hidden="true" className="h-4 w-4" />
          Editar campaña
        </button>
        {campaign.status === 'ACTIVE' && (
          <>
            <button type="button" onClick={() => setPendingStatus('COMPLETED')} className="btn btn-primary">
              <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
              Completar
            </button>
            <button type="button" onClick={() => setPendingStatus('CANCELLED')} className="btn btn-danger">
              <XCircle aria-hidden="true" className="h-4 w-4" />
              Cancelar
            </button>
          </>
        )}
        {campaign.status !== 'ACTIVE' && (
          <button type="button" onClick={() => setPendingStatus('ACTIVE')} className="btn btn-primary">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
            Reactivar
          </button>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="campaign-metrics-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 id="campaign-metrics-title" className="font-headline text-xl font-semibold text-white">
              Avance de recaudación
            </h2>
            <Badge tone={statusTone(campaign.status)}>{campaignStatusLabel(campaign.status)}</Badge>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <p className="text-xs text-on-surface-variant">Recaudado</p>
              <p className="mt-2 font-headline text-2xl font-semibold tabular-nums text-secondary">{formatCLP(campaign.currentAmount)}</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <p className="text-xs text-on-surface-variant">Meta</p>
              <p className="mt-2 font-headline text-2xl font-semibold tabular-nums text-white">{formatCLP(campaign.goalAmount)}</p>
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <p className="text-xs text-on-surface-variant">Avance real</p>
              <p className="mt-2 font-headline text-2xl font-semibold tabular-nums text-tertiary">{progress.toFixed(0)}%</p>
            </div>
          </div>

          <div className="mt-5">
            <ProgressBar value={progress} label={`Progreso de ${campaign.name}`} tone={progress >= 100 ? 'secondary' : 'tertiary'} />
            <p className="mt-2 text-xs text-on-surface-variant">
              Calculado con los montos actuales de la campaña.
              {campaign._count
                ? ` ${campaign._count.donations} ${campaign._count.donations === 1 ? 'donación completada asociada' : 'donaciones completadas asociadas'}.`
                : ''}
            </p>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-white/[0.07] pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-on-surface-variant">Inicio</dt>
              <dd className="mt-1 font-medium text-white">{formatDate(campaign.startDate)}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Fecha límite</dt>
              <dd className="mt-1 font-medium text-white">{formatDate(campaign.endDate, 'Sin fecha límite')}</dd>
            </div>
          </dl>

          {statusMutation.isError && (
            <p role="alert" className="mt-5 rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
              {getApiErrorMessage(statusMutation.error, 'No pudimos actualizar el estado de la campaña.')}
            </p>
          )}
        </section>

        <aside className="space-y-6">
          <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="campaign-p2p-title">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-tertiary">Recaudación personal</p>
                <h2 id="campaign-p2p-title" className="mt-1 font-headline text-xl font-semibold text-white">
                  Páginas P2P
                </h2>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tertiary/10 text-tertiary">
                <Link2 aria-hidden="true" className="h-5 w-5" />
              </span>
            </div>

            <TransitionLink to={`/dashboard/campaigns/${campaign.id}/p2p`} direction="forward" className="btn btn-tertiary mt-5 w-full">
              Crear página P2P
            </TransitionLink>

            {donationsQuery.isLoading ? (
              <LoadingState label="Buscando páginas P2P…" compact />
            ) : p2pPages.length > 0 ? (
              <ul className="mt-4 space-y-2">
                {p2pPages.map((page) => (
                  <li key={page.key} className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                    <p className="truncate text-sm font-medium text-white">{page.title}</p>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {formatCLP(page.totalSucceeded)} en aportes completados
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <TransitionLink
                        to={`/dashboard/campaigns/${campaign.id}/p2p/${page.pageId}`}
                        direction="forward"
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-white/[0.06] px-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.1]"
                      >
                        Administrar
                      </TransitionLink>
                      <a
                        href={`/p2p/${page.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg bg-white/[0.06] px-3 text-xs font-semibold text-primary-fixed-dim transition-colors hover:bg-white/[0.1]"
                      >
                        <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                        Vista pública
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4 rounded-xl border border-white/8 bg-white/[0.03] p-4 text-sm leading-relaxed text-on-surface-variant">
                {donationsQuery.isError
                  ? 'No pudimos consultar las páginas asociadas a donaciones.'
                  : 'Todavía no hay páginas P2P con aportes registrados.'}
              </div>
            )}

            <div className="mt-4">
              <InfoNotice tone="neutral">
                Solo se listan páginas con aportes registrados. El listado completo de páginas requiere un endpoint de listado en PIN-122.
              </InfoNotice>
            </div>
          </section>

          <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="campaign-help-title">
            <h2 id="campaign-help-title" className="font-headline text-lg font-semibold text-white">
              Datos de la campaña
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-2">
                <Calendar aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" />
                <div>
                  <dt className="text-xs text-on-surface-variant">Identificador</dt>
                  <dd className="mt-0.5 break-all font-mono text-xs text-[#d5dce4]">{campaign.id}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Target aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" />
                <div>
                  <dt className="text-xs text-on-surface-variant">Donaciones completadas</dt>
                  <dd className="mt-0.5 font-medium text-white">{campaign._count?.donations ?? '—'}</dd>
                </div>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <Modal
        open={editOpen}
        onClose={() => {
          if (!updateMutation.isPending) setEditOpen(false);
        }}
        title="Editar campaña"
        description="Actualiza nombre, descripción o meta. La API de campañas permite estos campos en PATCH /campaigns/:id."
      >
        <form
          onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            const name = String(formData.get('name') ?? '').trim();
            const description = String(formData.get('description') ?? '').trim();
            const goalAmount = Number(formData.get('goalAmount'));
            if (!name || !Number.isFinite(goalAmount) || goalAmount < 0) return;
            updateMutation.mutate({
              name,
              description,
              goalAmount,
            });
          }}
          className="space-y-5"
        >
          <div>
            <label htmlFor="edit-campaign-name" className="mb-2 block text-sm font-medium text-on-surface">
              Nombre de la campaña
            </label>
            <input id="edit-campaign-name" name="name" required maxLength={160} autoComplete="off" defaultValue={campaign.name} className="field" />
          </div>
          <div>
            <label htmlFor="edit-campaign-goal" className="mb-2 block text-sm font-medium text-on-surface">
              Meta en pesos chilenos
            </label>
            <input
              id="edit-campaign-goal"
              name="goalAmount"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              required
              autoComplete="off"
              defaultValue={Number(campaign.goalAmount ?? 0)}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="edit-campaign-description" className="mb-2 block text-sm font-medium text-on-surface">
              Descripción
            </label>
            <textarea
              id="edit-campaign-description"
              name="description"
              rows={4}
              autoComplete="off"
              defaultValue={campaign.description ?? ''}
              className="field resize-y"
            />
          </div>

          {updateMutation.isError && (
            <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
              {getApiErrorMessage(updateMutation.error, 'No pudimos guardar los cambios de la campaña.')}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setEditOpen(false)} disabled={updateMutation.isPending} className="btn btn-ghost">
              Cancelar
            </button>
            <button type="submit" disabled={updateMutation.isPending} className="btn btn-tertiary">
              {updateMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
                  Guardando…
                </>
              ) : (
                <>
                  <Save aria-hidden="true" className="h-5 w-5" />
                  Guardar cambios
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={pendingStatus !== null}
        onClose={() => {
          if (!statusMutation.isPending) setPendingStatus(null);
        }}
        title={pendingStatus ? actionConfig[pendingStatus].title : ''}
        description={pendingStatus ? actionConfig[pendingStatus].description : undefined}
        size="sm"
      >
        {pendingStatus && (
          <div className="space-y-5">
            {statusMutation.isError && (
              <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
                {getApiErrorMessage(statusMutation.error, 'No pudimos actualizar el estado de la campaña.')}
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setPendingStatus(null)} disabled={statusMutation.isPending} className="btn btn-ghost">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => statusMutation.mutate(pendingStatus)}
                disabled={statusMutation.isPending}
                className={`btn ${actionConfig[pendingStatus].tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
              >
                {statusMutation.isPending ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
                    Guardando…
                  </>
                ) : (
                  <>
                    <Check aria-hidden="true" className="h-5 w-5" />
                    {actionConfig[pendingStatus].confirmLabel}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
