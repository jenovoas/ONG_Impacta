import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { HandHeart, HeartHandshake, Repeat, Search, UsersRound } from 'lucide-react';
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
  buildDonors,
  formatCLP,
  formatDate,
  type DonationForAdmin,
} from '../lib/admin';

export const Donors: React.FC = () => {
  const [search, setSearch] = useState('');

  const { data: donations = [], isLoading, isError, refetch } = useQuery<DonationForAdmin[]>({
    queryKey: ['donations', 'donors'],
    queryFn: async () => {
      const { data } = await client.get<DonationForAdmin[]>('/donations');
      return Array.isArray(data) ? data : [];
    },
  });

  const donors = useMemo(() => buildDonors(donations), [donations]);
  const normalizedSearch = search.trim().toLowerCase();
  const filteredDonors = donors.filter((donor) => {
    if (!normalizedSearch) return true;
    return `${donor.name} ${donor.email ?? ''}`.toLowerCase().includes(normalizedSearch);
  });

  const identifiedDonors = donors.filter((donor) => donor.memberId !== null);
  const totalSucceeded = donors.reduce((sum, donor) => sum + donor.totalSucceeded, 0);
  const recurringDonors = identifiedDonors.filter((donor) => donor.recurringCount > 0).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operación"
        title="Donantes"
        description="Personas que han aportado a tu organización, agrupadas a partir de las donaciones reales registradas."
        accent="secondary"
      >
        <TransitionLink to="/dashboard/donations" direction="forward" className="btn btn-ghost">
          <HandHeart aria-hidden="true" className="h-4 w-4" />
          Ver donaciones
        </TransitionLink>
      </PageHeader>

      <InfoNotice title="Vista derivada de donaciones">
        Esta vista agrupa <code className="text-[#d5dce4]">GET /donations</code> por miembro. El backend aún no expone un endpoint consolidado de donantes; se solicita para PIN-122.
      </InfoNotice>

      {isLoading ? (
        <div className="panel-soft rounded-2xl">
          <LoadingState label="Cargando donantes…" />
        </div>
      ) : isError ? (
        <ErrorState message="No pudimos cargar las donaciones para construir la vista de donantes." onRetry={() => void refetch()} />
      ) : donations.length === 0 ? (
        <EmptyState
          icon={HeartHandshake}
          title="Aún no hay donantes para mostrar"
          description="Cuando tu organización reciba donaciones, las personas aparecerán aquí agrupadas por sus aportes."
          tone="secondary"
        >
          <TransitionLink to="/dashboard/campaigns" direction="forward" className="btn btn-ghost">
            Ver campañas
          </TransitionLink>
        </EmptyState>
      ) : (
        <>
          <section aria-label="Indicadores de donantes" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="panel rounded-2xl p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-on-surface-variant">Donantes identificados</p>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                  <UsersRound aria-hidden="true" className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-4 font-headline text-3xl font-semibold tabular-nums text-white">{identifiedDonors.length}</p>
              <p className="mt-2 text-xs text-on-surface-variant">Personas distintas con al menos una donación asociada.</p>
            </div>
            <div className="panel rounded-2xl p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-on-surface-variant">Total confirmado</p>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary-fixed-dim">
                  <HandHeart aria-hidden="true" className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-4 font-headline text-3xl font-semibold tabular-nums text-white">{formatCLP(totalSucceeded)}</p>
              <p className="mt-2 text-xs text-on-surface-variant">Suma de donaciones con estado completado.</p>
            </div>
            <div className="panel rounded-2xl p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-on-surface-variant">Con recurrencia</p>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-tertiary/10 text-tertiary">
                  <Repeat aria-hidden="true" className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-4 font-headline text-3xl font-semibold tabular-nums text-white">{recurringDonors}</p>
              <p className="mt-2 text-xs text-on-surface-variant">Donantes con alguna donación recurrente registrada.</p>
            </div>
          </section>

          <section className="panel flex flex-col gap-3 rounded-2xl p-4" aria-label="Buscar donantes">
            <div className="relative min-w-0">
              <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant" />
              <input
                type="search"
                aria-label="Buscar donante por nombre o correo"
                placeholder="Buscar por nombre o correo…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="field pl-11"
              />
            </div>
            <p className="px-1 text-sm text-on-surface-variant" aria-live="polite">
              {filteredDonors.length} {filteredDonors.length === 1 ? 'grupo' : 'grupos'} de donantes
            </p>
          </section>

          {filteredDonors.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No encontramos donantes con esa búsqueda"
              description="Prueba con otro nombre o correo electrónico."
              tone="secondary"
            />
          ) : (
            <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {filteredDonors.map((donor) => {
                const anonymous = donor.memberId === null;
                return (
                  <li key={donor.key} className="panel flex flex-col rounded-2xl p-5">
                    <div className="flex items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary/10 font-semibold text-secondary">
                        {anonymous ? <HeartHandshake aria-hidden="true" className="h-5 w-5" /> : donor.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-semibold text-white">{donor.name}</h2>
                        <p className="mt-1 break-all text-sm text-on-surface-variant">{donor.email || 'Sin correo asociado'}</p>
                      </div>
                      {donor.recurringCount > 0 && (
                        <Badge tone="info" icon={Repeat}>
                          Recurrente
                        </Badge>
                      )}
                    </div>

                    <dl className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                        <dt className="text-xs text-on-surface-variant">Total confirmado</dt>
                        <dd className="mt-1 font-semibold tabular-nums text-secondary">{formatCLP(donor.totalSucceeded)}</dd>
                      </div>
                      <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                        <dt className="text-xs text-on-surface-variant">Donaciones</dt>
                        <dd className="mt-1 text-sm font-medium text-white">
                          {donor.succeededCount} exitosas de {donor.registeredCount}
                        </dd>
                      </div>
                    </dl>

                    <p className="mt-4 text-xs text-on-surface-variant">
                      Último aporte registrado: {formatDate(donor.lastDonationAt)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
};
