import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Heart, LoaderCircle, Target } from 'lucide-react';
import client from '../api/client';
import { formatCLP, formatDate } from '../lib/admin';
import { PaymentsUnavailableNotice } from '../components/PaymentsUnavailableNotice';
import { P2PDonationForm } from '../components/P2PDonationForm';
import { PAYMENTS_ENABLED } from '../lib/payments';

// Contrato público de GET /api/p2p/:slug: solo campos públicos,
// sin IDs internos, email ni datos de socios o donantes.
interface PublicPage {
  title: string;
  currentAmount: number | string;
  personalGoal: number | string | null;
  percentRaised: number;
  daysLeft: number | null;
  organization: { name: string; logo: string | null };
  campaign: { name: string; description: string | null; endDate: string | null };
  donations: Array<{ amount: number | string; createdAt: string }>;
}

export default function P2PPublicPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-p2p', slug],
    queryFn: async () => (await client.get<PublicPage>(`/p2p/${slug}`)).data,
    enabled: Boolean(slug),
  });
  const { data: paymentsStatus } = useQuery({
    queryKey: ['public-p2p-payments', slug],
    queryFn: async () =>
      (await client.get<{ enabled: boolean }>(`/p2p/${slug}/payments`)).data,
    enabled: Boolean(slug && PAYMENTS_ENABLED),
    retry: false,
  });

  if (isLoading) {
    return (
      <main role="status" className="grid min-h-screen place-items-center bg-surface-container-lowest px-4">
        <div className="flex items-center gap-3 rounded-2xl bg-surface-container px-5 py-4">
          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin text-primary" />
          <span className="text-sm">Cargando página de recaudación…</span>
        </div>
      </main>
    );
  }

  if (isError || !data) {
    return (
      <main className="grid min-h-screen place-items-center bg-surface-container-lowest px-5">
        <section role="alert" className="max-w-lg rounded-2xl border border-white/10 bg-surface-container p-8 text-center">
          <h1 className="font-headline text-2xl font-semibold text-white">Página no disponible</h1>
          <p className="mt-3 text-on-surface-variant">No encontramos una página activa con este enlace.</p>
        </section>
      </main>
    );
  }

  const raised = Number(data.currentAmount || 0);
  const goal = data.personalGoal == null ? null : Number(data.personalGoal);
  const percent = Math.max(0, Math.min(100, Number(data.percentRaised) || 0));
  const donations = data.donations ?? [];
  const canDonateOnline = PAYMENTS_ENABLED && paymentsStatus?.enabled === true;

  return (
    <main className="min-h-screen overflow-x-hidden bg-surface-container-lowest px-4 py-8 text-on-surface sm:px-6 sm:py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="panel rounded-3xl p-6 sm:p-10">
          {data.organization.logo && (
            <img
              src={data.organization.logo}
              alt={`Logo de ${data.organization.name}`}
              width={160}
              height={56}
              className="mb-5 h-14 max-w-40 object-contain"
            />
          )}
          <p className="text-sm font-semibold text-secondary">{data.organization.name}</p>
          <h1 className="mt-2 text-balance font-headline text-3xl font-semibold text-white sm:text-4xl">{data.title}</h1>
          <p className="mt-3 leading-relaxed text-on-surface-variant">
            {data.organization.name} te invita a apoyar{' '}
            <strong className="text-white">{data.campaign.name}</strong>.
          </p>
          {data.campaign.description && (
            <p className="mt-5 leading-relaxed text-on-surface-variant">{data.campaign.description}</p>
          )}

          <div className="mt-7 rounded-2xl border border-white/8 bg-surface-container-high p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-on-surface-variant">Recaudado</p>
                <p className="mt-1 font-headline text-3xl font-semibold tabular-nums text-white">{formatCLP(raised)}</p>
              </div>
              {goal !== null && (
                <div className="text-left sm:text-right">
                  <p className="text-sm text-on-surface-variant">Meta personal</p>
                  <p className="mt-1 font-semibold tabular-nums text-tertiary">{formatCLP(goal)}</p>
                </div>
              )}
            </div>
            {goal !== null && (
              <>
                <div
                  role="progressbar"
                  aria-label="Avance de la meta personal"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(percent)}
                  className="mt-5 h-3 overflow-hidden rounded-full bg-surface-container-highest"
                >
                  <div className="h-full rounded-full bg-secondary transition-[width] duration-700 ease-out" style={{ width: `${percent}%` }} />
                </div>
                <p className="mt-2 text-sm text-on-surface-variant">{percent}% de la meta</p>
              </>
            )}
            {data.daysLeft !== null && (
              <p className="mt-3 text-sm text-on-surface-variant">
                {data.daysLeft === 0 ? 'La campaña termina hoy.' : `Quedan ${data.daysLeft} días de campaña.`}
              </p>
            )}
            {data.campaign.endDate && (
              <p className="mt-1 text-xs text-on-surface-variant">Fecha límite: {formatDate(data.campaign.endDate)}</p>
            )}
          </div>
        </header>

        {canDonateOnline && slug ? <P2PDonationForm slug={slug} /> : <PaymentsUnavailableNotice enabled={false} />}

        <section className="panel rounded-3xl p-6 sm:p-8" aria-labelledby="p2p-recent-donations">
          <div className="flex items-center gap-3">
            <Target aria-hidden="true" className="h-5 w-5 text-tertiary" />
            <h2 id="p2p-recent-donations" className="font-headline text-xl font-semibold text-white">
              Aportes recientes
            </h2>
          </div>
          {donations.length === 0 ? (
            <p className="mt-4 rounded-xl border border-white/8 bg-surface-container-high p-4 text-sm text-on-surface-variant">
              Aún no hay aportes registrados. Puedes ser la primera persona en apoyar.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-white/8" aria-label="Listado de aportes recientes">
              {donations.map((donation, index) => (
                <li key={`${donation.createdAt}-${index}`} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-on-surface-variant">Aporte a la campaña</p>
                    <p className="mt-0.5 text-xs text-on-surface-variant/80">
                      <time dateTime={donation.createdAt}>{formatDate(donation.createdAt)}</time>
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-white">{formatCLP(donation.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-5 flex items-center gap-2 text-xs text-on-surface-variant">
            <Heart aria-hidden="true" className="h-4 w-4 text-secondary" />
            Aportes informados por {data.organization.name}.
          </p>
        </section>
      </div>
    </main>
  );
}
