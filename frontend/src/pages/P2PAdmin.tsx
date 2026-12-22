import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, ExternalLink, Link2, Plus, Target } from 'lucide-react';
import client from '../api/client';
import { TransitionLink } from '../components/TransitionLink';
import {
  Badge,
  EmptyState,
  ErrorState,
  InfoNotice,
  LoadingState,
  PageHeader,
} from '../components/ui/Primitives';
import {
  buildP2PPageRefs,
  campaignStatusLabel,
  formatCLP,
  type CampaignForAdmin,
  type DonationForAdmin,
} from '../lib/admin';

export const P2PAdmin: React.FC = () => {
  const campaignsQuery = useQuery<CampaignForAdmin[]>({
    queryKey: ['campaigns', 'ALL'],
    queryFn: async () => {
      const { data } = await client.get<CampaignForAdmin[]>('/campaigns');
      return Array.isArray(data) ? data : [];
    },
  });

  const donationsQuery = useQuery<DonationForAdmin[]>({
    queryKey: ['donations', 'p2p'],
    queryFn: async () => {
      const { data } = await client.get<DonationForAdmin[]>('/donations');
      return Array.isArray(data) ? data : [];
    },
  });

  const campaigns = campaignsQuery.data ?? [];
  const campaignById = new Map(campaigns.map((campaign) => [campaign.id, campaign]));
  const pages = buildP2PPageRefs(donationsQuery.data ?? []);
  const activeCampaigns = campaigns.filter((campaign) => campaign.status === 'ACTIVE');

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operación"
        title="Páginas P2P"
        description="Crea y administra páginas de recaudación personal asociadas a tus campañas, con enlace y QR listos para compartir."
        accent="tertiary"
      />

      <InfoNotice title="Listado basado en aportes reales">
        La API actual permite crear, consultar y editar una página P2P por identificador, pero aún no expone un listado completo por campaña. Aquí verás las páginas que ya registran donaciones en <code className="text-white">GET /donations</code>.
      </InfoNotice>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="p2p-pages-title">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-tertiary">Seguimiento</p>
              <h2 id="p2p-pages-title" className="mt-1 font-headline text-xl font-semibold text-white">
                Páginas con aportes registrados
              </h2>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tertiary/10 text-tertiary">
              <Link2 aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>

          {donationsQuery.isLoading ? (
            <LoadingState label="Cargando páginas P2P…" compact />
          ) : donationsQuery.isError ? (
            <ErrorState
              message="No pudimos consultar las donaciones para listar páginas P2P."
              onRetry={() => void donationsQuery.refetch()}
            />
          ) : pages.length === 0 ? (
            <EmptyState
              icon={Link2}
              title="Aún no hay páginas P2P con aportes"
              description="Crea una página desde una campaña activa. Cuando reciba su primera donación aparecerá aquí."
              tone="tertiary"
            />
          ) : (
            <ul className="space-y-3">
              {pages.map((page) => {
                const campaign = campaignById.get(page.campaignId);
                return (
                  <li key={page.key} className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-white">{page.title}</h3>
                        <p className="mt-1 break-all text-xs text-on-surface-variant">/p2p/{page.slug}</p>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          Campaña: {campaign?.name || 'Campaña no disponible'}
                        </p>
                      </div>
                      <Badge tone="warning">{formatCLP(page.totalSucceeded)}</Badge>
                    </div>
                    <p className="mt-2 text-xs text-on-surface-variant">
                      {page.registeredDonations} {page.registeredDonations === 1 ? 'donación registrada' : 'donaciones registradas'}
                    </p>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <TransitionLink
                        to={`/dashboard/campaigns/${page.campaignId}/p2p/${page.pageId}`}
                        direction="forward"
                        className="btn btn-ghost flex-1"
                      >
                        Administrar página
                      </TransitionLink>
                      <a
                        href={`/p2p/${page.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-ghost flex-1 text-primary-fixed-dim"
                      >
                        <ExternalLink aria-hidden="true" className="h-4 w-4" />
                        Vista pública
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="p2p-create-title">
          <div className="mb-5">
            <p className="text-sm font-semibold text-tertiary">Crear página</p>
            <h2 id="p2p-create-title" className="mt-1 font-headline text-xl font-semibold text-white">
              Elige una campaña
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              Abre el formulario de creación para la campaña que quieres impulsar.
            </p>
          </div>

          {campaignsQuery.isLoading ? (
            <LoadingState label="Cargando campañas…" compact />
          ) : campaignsQuery.isError ? (
            <ErrorState
              message="No pudimos cargar las campañas."
              onRetry={() => void campaignsQuery.refetch()}
            />
          ) : activeCampaigns.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No hay campañas activas"
              description="Activa o crea una campaña para asociarle una página P2P."
              tone="tertiary"
            >
              <TransitionLink to="/dashboard/campaigns" direction="forward" className="btn btn-ghost">
                Ir a campañas
              </TransitionLink>
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {activeCampaigns.map((campaign) => (
                <li key={campaign.id}>
                  <TransitionLink
                    to={`/dashboard/campaigns/${campaign.id}/p2p`}
                    direction="forward"
                    className="interactive-card flex min-h-16 items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-4 py-3 transition-colors hover:border-tertiary/40"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tertiary/10 text-tertiary">
                      <Plus aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">{campaign.name}</span>
                      <span className="mt-0.5 block text-xs text-on-surface-variant">
                        {campaignStatusLabel(campaign.status)} · meta {formatCLP(campaign.goalAmount)}
                      </span>
                    </span>
                    <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-on-surface-variant" />
                  </TransitionLink>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
