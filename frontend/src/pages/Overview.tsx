import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  DollarSign,
  HandHeart,
  Megaphone,
  Newspaper,
  RefreshCw,
  Target,
  UserCog,
  UserPlus,
  UserRound,
  Users,
  HeartHandshake,
  Link2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import client from '../api/client';
import { TransitionLink } from '../components/TransitionLink';
import { Badge, ErrorState, LoadingState, PageHeader, ProgressBar } from '../components/ui/Primitives';
import {
  campaignProgress,
  campaignStatusLabel,
  donationStatusLabel,
  formatCLP,
  formatDate,
  type CampaignForAdmin,
  type DonationForAdmin,
} from '../lib/admin';

type OrganizationSummary = {
  totalAmount: number | string;
  donationsCount: number;
  membersCount: number;
  campaignsCount: number;
};

const statAccents = {
  primary: 'bg-primary/10 text-primary-fixed-dim',
  secondary: 'bg-secondary/10 text-secondary',
  tertiary: 'bg-tertiary/10 text-tertiary',
  neutral: 'bg-white/[0.06] text-white',
};

const StatCard = ({
  title,
  value,
  helper,
  icon: Icon,
  accent,
  delay,
}: {
  title: string;
  value: string | number;
  helper: string;
  icon: LucideIcon;
  accent: keyof typeof statAccents;
  delay: number;
}) => (
  <motion.article
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay, duration: 0.25 }}
    className="panel flex min-h-36 flex-col justify-between rounded-2xl p-5 sm:p-6"
  >
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-sm font-medium text-on-surface-variant">{title}</p>
        <p className="mt-4 font-headline text-3xl font-semibold tracking-tight text-white tabular-nums sm:text-4xl">{value}</p>
      </div>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${statAccents[accent]}`}>
        <Icon aria-hidden="true" className="h-5 w-5" />
      </span>
    </div>
    <p className="mt-3 text-xs leading-relaxed text-[#aeb8c4]">{helper}</p>
  </motion.article>
);

const firstSteps = [
  {
    to: '/dashboard/organization',
    title: 'Completa tu perfil y logo',
    description: 'Ayuda a las personas a reconocer tu organización.',
    icon: UserRound,
    iconClass: 'bg-primary/10 text-primary-fixed-dim',
  },
  {
    to: '/dashboard/campaigns',
    title: 'Publica tu primera campaña',
    description: 'Invita a tu comunidad a apoyar una iniciativa.',
    icon: Megaphone,
    iconClass: 'bg-secondary/10 text-secondary',
  },
  {
    to: '/dashboard/users',
    title: 'Invita a tu equipo',
    description: 'Suma a las personas que colaboran contigo.',
    icon: UserPlus,
    iconClass: 'bg-tertiary/10 text-tertiary',
  },
];

const quickLinks = [
  { to: '/dashboard/publications', label: 'Publicaciones', description: 'Estado del módulo editorial', icon: Newspaper },
  { to: '/dashboard/donors', label: 'Donantes', description: 'Aportes agrupados por persona', icon: HeartHandshake },
  { to: '/dashboard/p2p', label: 'Páginas P2P', description: 'Recaudación personal y enlaces', icon: Link2 },
  { to: '/dashboard/users', label: 'Usuarios', description: 'Accesos de la organización', icon: UserCog },
];

export const Overview: React.FC = () => {
  const summaryQuery = useQuery<OrganizationSummary>({
    queryKey: ['org-summary'],
    queryFn: async () => {
      const { data } = await client.get('/organizations/me/summary');
      return data;
    },
  });

  const activeCampaignsQuery = useQuery<CampaignForAdmin[]>({
    queryKey: ['campaigns', 'ACTIVE'],
    queryFn: async () => {
      const { data } = await client.get('/campaigns', { params: { status: 'ACTIVE' } });
      return Array.isArray(data) ? data : [];
    },
  });

  const recentDonationsQuery = useQuery<DonationForAdmin[]>({
    queryKey: ['donations', 'recent'],
    queryFn: async () => {
      const { data } = await client.get('/donations');
      return Array.isArray(data) ? data.slice(0, 5) : [];
    },
  });

  const refreshing = summaryQuery.isFetching || activeCampaignsQuery.isFetching || recentDonationsQuery.isFetching;

  const refreshAll = () => {
    void summaryQuery.refetch();
    void activeCampaignsQuery.refetch();
    void recentDonationsQuery.refetch();
  };

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Resumen de tu organización" title="Tu trabajo, en perspectiva" description="Revisa los aportes confirmados, las personas activas y las campañas en marcha." />
        <div className="panel-soft flex items-center justify-center rounded-2xl px-6 py-20">
          <LoadingState label="Cargando el resumen de tu organización…" />
        </div>
      </div>
    );
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <div className="space-y-8">
        <PageHeader eyebrow="Resumen de tu organización" title="Tu trabajo, en perspectiva" description="Revisa los aportes confirmados, las personas activas y las campañas en marcha." />
        <ErrorState
          message="No pudimos cargar el resumen de la organización. Revisa tu conexión e inténtalo de nuevo."
          onRetry={refreshAll}
        />
      </div>
    );
  }

  const summary = summaryQuery.data;
  const activeCampaigns = activeCampaignsQuery.data ?? [];
  const recentDonations = recentDonationsQuery.data ?? [];

  return (
    <div className="space-y-8 sm:space-y-10">
      <PageHeader
        eyebrow="Resumen de tu organización"
        title="Tu trabajo, en perspectiva"
        description="Indicadores confirmados por la API y actividad reciente de tu organización. Sin estimaciones ni porcentajes simulados."
        accent="secondary"
      >
        <button type="button" onClick={refreshAll} disabled={refreshing} className="btn btn-ghost">
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Actualizando…' : 'Actualizar datos'}
        </button>
      </PageHeader>

      <section aria-labelledby="first-steps-title" className="panel rounded-2xl p-5 sm:p-7">
        <div className="mb-5">
          <p className="text-sm font-semibold text-secondary">Para comenzar</p>
          <h2 id="first-steps-title" className="mt-1 font-headline text-xl font-semibold text-white">
            Tres primeros pasos sugeridos
          </h2>
        </div>
        <ol className="grid gap-3 md:grid-cols-3">
          {firstSteps.map((step) => (
            <li key={step.title}>
              <TransitionLink
                to={step.to}
                direction="forward"
                className="interactive-card group flex h-full min-h-24 flex-col rounded-xl border border-white/8 bg-white/[0.03] p-4 transition-colors hover:border-primary/35"
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${step.iconClass}`}>
                  <step.icon aria-hidden="true" className="h-4 w-4" />
                </span>
                <span className="mt-3 flex items-start justify-between gap-2">
                  <span className="font-semibold text-white">{step.title}</span>
                  <ArrowUpRight aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-on-surface-variant transition-colors group-hover:text-primary-fixed-dim" />
                </span>
                <span className="mt-1 text-sm leading-relaxed text-on-surface-variant">{step.description}</span>
              </TransitionLink>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Indicadores de la organización" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Recaudación confirmada" value={formatCLP(summary.totalAmount)} helper="Suma de donaciones con estado completado." icon={DollarSign} accent="primary" delay={0.03} />
        <StatCard title="Donaciones completadas" value={summary.donationsCount} helper="Aportes exitosos registrados en la organización." icon={HandHeart} accent="secondary" delay={0.07} />
        <StatCard title="Miembros activos" value={summary.membersCount} helper="Personas con estado activo en el directorio." icon={Users} accent="tertiary" delay={0.11} />
        <StatCard title="Campañas activas" value={summary.campaignsCount} helper="Campañas actualmente en curso." icon={Target} accent="neutral" delay={0.15} />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="active-campaigns-title">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-tertiary">
                <Target aria-hidden="true" className="h-4 w-4" />
                <span className="text-sm font-medium">Campañas</span>
              </div>
              <h2 id="active-campaigns-title" className="font-headline text-xl font-semibold text-white sm:text-2xl">
                Campañas activas
              </h2>
            </div>
            <TransitionLink
              to="/dashboard/campaigns?status=ACTIVE"
              direction="forward"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-fixed-dim transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              Ver campañas
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </TransitionLink>
          </div>

          {activeCampaignsQuery.isLoading ? (
            <LoadingState label="Cargando campañas activas…" compact />
          ) : activeCampaignsQuery.isError ? (
            <p role="alert" className="rounded-xl bg-error/10 px-4 py-4 text-sm text-[#ffd7d2]">
              No pudimos cargar las campañas activas.
            </p>
          ) : activeCampaigns.length === 0 ? (
            <div className="rounded-xl border border-white/8 bg-white/[0.03] px-5 py-8 text-center">
              <Target aria-hidden="true" className="mx-auto h-6 w-6 text-tertiary" />
              <p className="mt-3 font-medium text-white">No hay campañas activas</p>
              <p className="mt-1 text-sm text-on-surface-variant">Cuando actives una campaña aparecerá aquí con su avance real.</p>
              <TransitionLink to="/dashboard/campaigns" direction="forward" className="btn btn-ghost mt-5">
                Ir a campañas
              </TransitionLink>
            </div>
          ) : (
            <ul className="space-y-3">
              {activeCampaigns.slice(0, 4).map((campaign) => {
                const progress = campaignProgress(campaign.currentAmount, campaign.goalAmount);
                const goal = Number(campaign.goalAmount ?? 0);
                return (
                  <li key={campaign.id} className="rounded-xl border border-white/8 bg-white/[0.025] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-white">{campaign.name}</h3>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          {formatCLP(campaign.currentAmount)} de {formatCLP(goal)}
                          {campaign.endDate ? ` · hasta ${formatDate(campaign.endDate)}` : ' · sin fecha límite'}
                        </p>
                      </div>
                      <Badge tone="success">{campaignStatusLabel(campaign.status)}</Badge>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <ProgressBar value={progress} label={`Avance de ${campaign.name}`} tone="tertiary" />
                      </div>
                      <span className="w-12 text-right text-sm font-semibold tabular-nums text-tertiary">
                        {progress.toFixed(0)}%
                      </span>
                    </div>
                    <TransitionLink
                      to={`/dashboard/campaigns/${campaign.id}`}
                      direction="forward"
                      className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-fixed-dim hover:text-white"
                    >
                      Ver detalle
                      <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                    </TransitionLink>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="recent-donations-title">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-secondary">
                <Activity aria-hidden="true" className="h-4 w-4" />
                <span className="text-sm font-medium">Actividad</span>
              </div>
              <h2 id="recent-donations-title" className="font-headline text-xl font-semibold text-white sm:text-2xl">
                Donaciones recientes
              </h2>
            </div>
            <TransitionLink
              to="/dashboard/donations"
              direction="forward"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary-fixed-dim transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              Ver donaciones
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </TransitionLink>
          </div>

          {recentDonationsQuery.isLoading ? (
            <LoadingState label="Cargando donaciones recientes…" compact />
          ) : recentDonationsQuery.isError ? (
            <p role="alert" className="rounded-xl bg-error/10 px-4 py-4 text-sm text-[#ffd7d2]">
              No pudimos cargar las donaciones recientes.
            </p>
          ) : recentDonations.length === 0 ? (
            <div className="rounded-xl border border-white/8 bg-white/[0.03] px-5 py-8 text-center">
              <HandHeart aria-hidden="true" className="mx-auto h-6 w-6 text-secondary" />
              <p className="mt-3 font-medium text-white">Aún no hay donaciones</p>
              <p className="mt-1 text-sm text-on-surface-variant">Cuando tu organización reciba aportes aparecerán aquí.</p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {recentDonations.map((donation) => {
                const donor = donation.member ? `${donation.member.firstName} ${donation.member.lastName}` : 'Donante anónimo';
                const succeeded = donation.status === 'SUCCEEDED';
                return (
                  <li key={donation.id}>
                    <TransitionLink
                      to={`/dashboard/donations/${donation.id}`}
                      direction="forward"
                      className="-mx-2 flex min-h-11 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-white/[0.04]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                        <HandHeart aria-hidden="true" className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{donor}</p>
                        <p className="mt-1 truncate text-xs text-on-surface-variant">
                          {formatDate(donation.createdAt)} · {donation.campaign?.name || 'Aporte general'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className={`text-sm font-semibold tabular-nums ${succeeded ? 'text-secondary' : 'text-on-surface-variant'}`}>
                          {formatCLP(donation.amount)}
                        </p>
                        <p className="mt-1 text-[11px] text-on-surface-variant">{donationStatusLabel(donation.status)}</p>
                      </div>
                    </TransitionLink>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="quick-links-title" className="space-y-4">
        <div>
          <h2 id="quick-links-title" className="font-headline text-xl font-semibold text-white">
            Accesos del panel
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">Entra directamente a los módulos de administración.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {quickLinks.map((item) => (
            <TransitionLink
              key={item.to}
              to={item.to}
              direction="forward"
              className="panel interactive-card group flex min-h-24 items-start gap-3 rounded-2xl p-4"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-fixed-dim">
                <item.icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-white">{item.label}</span>
                <span className="mt-1 block text-sm leading-relaxed text-on-surface-variant">{item.description}</span>
              </span>
              <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-on-surface-variant transition-colors group-hover:text-primary-fixed-dim" />
            </TransitionLink>
          ))}
        </div>
      </section>
    </div>
  );
};
