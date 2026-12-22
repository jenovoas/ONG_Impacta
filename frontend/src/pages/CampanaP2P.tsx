import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ExternalLink,
  LoaderCircle,
  Pencil,
  QrCode,
  Save,
  Share2,
} from 'lucide-react';
import client from '../api/client';
import { Modal } from '../components/ui/Modal';
import { TransitionLink } from '../components/TransitionLink';
import { useToast } from '../lib/toast';
import {
  Badge,
  ErrorState,
  InfoNotice,
  LoadingState,
  PageHeader,
  type BadgeTone,
} from '../components/ui/Primitives';
import { formatCLP, getApiErrorMessage } from '../lib/admin';
import { useTransitionNavigate } from '../lib/view-transition';

interface Campaign {
  id: string;
  name: string;
  status: string;
  goalAmount?: number | string;
  currentAmount?: number | string;
}

interface Member {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
}

interface MemberResponse {
  items: Member[];
  meta?: { page: number; totalPages: number; total: number };
}

interface P2PPage {
  id: string;
  title: string;
  slug: string;
  status: string;
  memberId: string;
  personalGoal: number | string | null;
  currentAmount?: number | string;
  member?: { firstName: string; lastName: string };
  campaign?: { name: string; goalAmount?: number | string; currentAmount?: number | string };
}

const pageStatusLabel = (status: string) => {
  if (status === 'ACTIVE') return 'Activa';
  if (status === 'CANCELLED') return 'Cancelada';
  if (status === 'COMPLETED') return 'Completada';
  return status;
};

const pageStatusTone = (status: string): BadgeTone => {
  if (status === 'ACTIVE') return 'success';
  if (status === 'CANCELLED') return 'danger';
  if (status === 'COMPLETED') return 'info';
  return 'neutral';
};

export function CampanaP2P() {
  const { campaignId, pageId } = useParams<{ campaignId: string; pageId?: string }>();
  const transitionNavigate = useTransitionNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [qrState, setQrState] = useState<{ url: string; data: string } | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const campaignQuery = useQuery<Campaign>({
    queryKey: ['campaign', campaignId],
    queryFn: async () => (await client.get<Campaign>(`/campaigns/${campaignId}`)).data,
    enabled: Boolean(campaignId),
  });

  const membersQuery = useQuery<Member[]>({
    queryKey: ['members', 'active', 'p2p'],
    queryFn: async () => {
      const { data } = await client.get<MemberResponse>('/members', {
        params: { status: 'ACTIVE', page: 1, pageSize: 100 },
      });
      return Array.isArray(data.items) ? data.items : [];
    },
  });

  const pageQuery = useQuery<P2PPage>({
    queryKey: ['p2p-page', campaignId, pageId],
    queryFn: async () => (await client.get<P2PPage>(`/campaigns/${campaignId}/p2p/${pageId}`)).data,
    enabled: Boolean(campaignId && pageId),
  });

  const createMutation = useMutation({
    mutationFn: async (values: { title: string; memberId: string; personalGoal?: number }) =>
      (await client.post<P2PPage>(`/campaigns/${campaignId}/p2p`, values)).data,
    onSuccess: (page) => {
      queryClient.setQueryData(['p2p-page', campaignId, page.id], page);
      void queryClient.invalidateQueries({ queryKey: ['p2p-page', campaignId] });
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      setFormError('');
      showToast('Página P2P creada.');
      transitionNavigate(`/dashboard/campaigns/${campaignId}/p2p/${page.id}`, 'forward', { replace: true });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (values: { title: string; memberId: string; personalGoal?: number | null }) =>
      (await client.patch<P2PPage>(`/campaigns/${campaignId}/p2p/${pageId}`, values)).data,
    onSuccess: (updatedPage) => {
      queryClient.setQueryData(['p2p-page', campaignId, pageId], updatedPage);
      setFormError('');
      showToast('Cambios guardados en la página P2P.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (status: 'ACTIVE' | 'CANCELLED') =>
      (await client.patch<P2PPage>(`/campaigns/${campaignId}/p2p/${pageId}`, { status })).data,
    onSuccess: (page, status) => {
      queryClient.setQueryData(['p2p-page', campaignId, pageId], page);
      setConfirmCancelOpen(false);
      showToast(status === 'CANCELLED' ? 'Página P2P cancelada.' : 'Página P2P reactivada.');
    },
  });

  const page = pageQuery.data ?? createMutation.data;
  const publicUrl = page ? `${window.location.origin}/p2p/${page.slug}` : '';
  const qr = qrState && qrState.url === publicUrl ? qrState.data : '';

  useEffect(() => {
    let active = true;
    if (!publicUrl) return undefined;
    QRCode.toDataURL(publicUrl, { width: 240, margin: 2, errorCorrectionLevel: 'M' })
      .then((data) => {
        if (active) setQrState({ url: publicUrl, data });
      })
      .catch(() => {
        if (active) setQrState({ url: publicUrl, data: '' });
      });
    return () => {
      active = false;
    };
  }, [publicUrl]);

  if (campaignQuery.isLoading || (pageId && pageQuery.isLoading)) {
    return <LoadingState label="Cargando página P2P…" />;
  }

  if (campaignQuery.isError || (pageId && pageQuery.isError) || !campaignQuery.data) {
    return (
      <div className="space-y-6">
        <TransitionLink
          to="/dashboard/p2p"
          direction="back"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim hover:text-white"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Volver a páginas P2P
        </TransitionLink>
        <ErrorState
          message="No pudimos cargar la campaña o la página P2P. Revisa el enlace e inténtalo de nuevo."
          onRetry={() => void (pageId ? pageQuery.refetch() : campaignQuery.refetch())}
        />
      </div>
    );
  }

  const activeMembers = membersQuery.data ?? [];

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const data = new FormData(event.currentTarget);
    const memberId = String(data.get('memberId') ?? '');
    if (!memberId) {
      setFormError('Selecciona un miembro activo para continuar.');
      return;
    }
    const goal = String(data.get('personalGoal') ?? '').trim();
    const parsedGoal = goal ? Number(goal) : null;
    if (parsedGoal !== null && (!Number.isFinite(parsedGoal) || parsedGoal < 0)) {
      setFormError('La meta personal debe ser un número igual o mayor a 0.');
      return;
    }
    const title = String(data.get('title') ?? '').trim();
    if (!title) {
      setFormError('Escribe un título para la página.');
      return;
    }
    if (page) {
      updateMutation.mutate({ title, memberId, personalGoal: parsedGoal });
    } else {
      createMutation.mutate({ title, memberId, ...(parsedGoal !== null ? { personalGoal: parsedGoal } : {}) });
    }
  };

  const copyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      showToast('Enlace público copiado.');
    } catch {
      showToast('No pudimos copiar el enlace. Selecciónalo y cópialo manualmente.', 'error');
    }
  };

  const availableMembers = activeMembers.filter((member) => member.status === 'ACTIVE');

  return (
    <div className="space-y-7">
      <TransitionLink
        to={page ? `/dashboard/campaigns/${campaignId}` : '/dashboard/p2p'}
        direction="back"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {page ? 'Volver a la campaña' : 'Volver a páginas P2P'}
      </TransitionLink>

      <PageHeader
        eyebrow="Página de recaudación personal"
        title={page ? 'Gestionar página P2P' : 'Crear página P2P'}
        description={`Campaña: ${campaignQuery.data.name}`}
        accent="tertiary"
      />

      {!page ? (
        <section className="panel max-w-2xl rounded-2xl p-5 sm:p-8" aria-labelledby="create-p2p-title">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-tertiary/10 text-tertiary">
              <Pencil aria-hidden="true" className="h-5 w-5" />
            </span>
            <h2 id="create-p2p-title" className="font-headline text-xl font-semibold text-white">
              Datos de la nueva página
            </h2>
          </div>

          {membersQuery.isLoading ? (
            <LoadingState label="Cargando miembros activos…" compact />
          ) : membersQuery.isError ? (
            <ErrorState
              message="No pudimos cargar los miembros. Inténtalo de nuevo."
              onRetry={() => void membersQuery.refetch()}
            />
          ) : availableMembers.length === 0 ? (
            <InfoNotice tone="warning" title="No hay miembros activos">
              Necesitas al menos un miembro activo en el directorio para asignar la página P2P. Regístralo o actívalo antes de continuar.
            </InfoNotice>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              <div>
                <label htmlFor="p2p-title" className="mb-2 block text-sm font-medium text-on-surface">
                  Título de la página
                </label>
                <input
                  id="p2p-title"
                  name="title"
                  required
                  maxLength={120}
                  autoComplete="off"
                  className="field"
                  placeholder="Ej.: Mi desafío por el bosque nativo…"
                />
              </div>
              <div>
                <label htmlFor="p2p-member" className="mb-2 block text-sm font-medium text-on-surface">
                  Miembro responsable
                </label>
                <select id="p2p-member" name="memberId" required defaultValue="" className="field">
                  <option value="" disabled>
                    Selecciona un miembro
                  </option>
                  {availableMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.firstName} {member.lastName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="p2p-goal" className="mb-2 block text-sm font-medium text-on-surface">
                  Meta personal en pesos chilenos <span className="text-on-surface-variant">(opcional)</span>
                </label>
                <input
                  id="p2p-goal"
                  name="personalGoal"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  autoComplete="off"
                  className="field"
                  placeholder="500000"
                />
              </div>
              {(formError || createMutation.isError) && (
                <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
                  {formError || getApiErrorMessage(createMutation.error, 'No pudimos crear la página. Revisa los datos e inténtalo de nuevo.')}
                </p>
              )}
              <button type="submit" disabled={createMutation.isPending} className="btn btn-tertiary w-full">
                {createMutation.isPending ? (
                  <>
                    <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                    Creando…
                  </>
                ) : (
                  <>
                    <Save aria-hidden="true" className="h-5 w-5" />
                    Crear página P2P
                  </>
                )}
              </button>
            </form>
          )}
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="panel rounded-2xl p-5 sm:p-8" aria-labelledby="edit-p2p-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="edit-p2p-title" className="font-headline text-xl font-semibold text-white">
                  Editar página P2P
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Estado: <span className="font-semibold text-white">{pageStatusLabel(page.status)}</span>
                </p>
              </div>
              <Badge tone={pageStatusTone(page.status)}>{pageStatusLabel(page.status)}</Badge>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
                <dt className="text-xs text-on-surface-variant">Recaudado en la página</dt>
                <dd className="mt-1 font-headline text-xl font-semibold tabular-nums text-secondary">
                  {formatCLP(page.currentAmount ?? page.campaign?.currentAmount ?? 0)}
                </dd>
              </div>
              <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
                <dt className="text-xs text-on-surface-variant">Meta personal</dt>
                <dd className="mt-1 font-headline text-xl font-semibold tabular-nums text-white">
                  {page.personalGoal == null ? 'Sin meta' : formatCLP(page.personalGoal)}
                </dd>
              </div>
            </dl>

            <form onSubmit={submit} className="mt-6 space-y-5">
              <div>
                <label htmlFor="p2p-title" className="mb-2 block text-sm font-medium text-on-surface">
                  Título de la página
                </label>
                <input
                  id="p2p-title"
                  name="title"
                  required
                  maxLength={120}
                  autoComplete="off"
                  defaultValue={page.title}
                  className="field"
                />
              </div>
              <div>
                <label htmlFor="p2p-member" className="mb-2 block text-sm font-medium text-on-surface">
                  Miembro responsable
                </label>
                <select id="p2p-member" name="memberId" required defaultValue={page.memberId} className="field">
                  <option value="" disabled>
                    Selecciona un miembro
                  </option>
                  {page.member && !availableMembers.some((member) => member.id === page.memberId) && (
                    <option value={page.memberId}>
                      {page.member.firstName} {page.member.lastName} (no activo)
                    </option>
                  )}
                  {availableMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.firstName} {member.lastName}
                    </option>
                  ))}
                </select>
                {membersQuery.isError && (
                  <p role="alert" className="mt-2 text-sm text-[#ffd7d2]">
                    No pudimos cargar los miembros para editar la persona responsable.
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="p2p-goal" className="mb-2 block text-sm font-medium text-on-surface">
                  Meta personal en pesos chilenos <span className="text-on-surface-variant">(opcional)</span>
                </label>
                <input
                  id="p2p-goal"
                  name="personalGoal"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  autoComplete="off"
                  defaultValue={page.personalGoal ?? ''}
                  className="field"
                />
              </div>

              {(formError || updateMutation.isError) && (
                <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
                  {formError || getApiErrorMessage(updateMutation.error, 'No pudimos guardar los cambios. Revisa los datos e inténtalo de nuevo.')}
                </p>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <button type="submit" disabled={updateMutation.isPending || membersQuery.isError} className="btn btn-tertiary flex-1">
                  {updateMutation.isPending ? (
                    <>
                      <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                      Guardando…
                    </>
                  ) : (
                    <>
                      <Save aria-hidden="true" className="h-5 w-5" />
                      Guardar cambios
                    </>
                  )}
                </button>
                {page.status !== 'COMPLETED' && (
                  page.status === 'ACTIVE' ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelOpen(true)}
                      className="btn btn-danger"
                    >
                      Cancelar página
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => statusMutation.mutate('ACTIVE')}
                      disabled={statusMutation.isPending}
                      className="btn btn-ghost"
                    >
                      {statusMutation.isPending ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                      Reactivar página
                    </button>
                  )
                )}
              </div>

              {statusMutation.isError && (
                <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
                  {getApiErrorMessage(statusMutation.error, 'No pudimos actualizar el estado. Inténtalo de nuevo.')}
                </p>
              )}
            </form>
          </section>

          <aside className="panel flex flex-col items-center rounded-2xl p-5 text-center sm:p-6" aria-labelledby="p2p-share-title">
            <QrCode aria-hidden="true" className="h-5 w-5 text-tertiary" />
            <h2 id="p2p-share-title" className="mt-2 font-headline text-lg font-semibold text-white">
              Comparte la página
            </h2>

            {qr ? (
              <img
                src={qr}
                alt={`Código QR para la página pública ${publicUrl}`}
                width={192}
                height={192}
                className="mt-4 h-48 w-48 rounded-xl bg-white p-2"
              />
            ) : (
              <p role="status" className="mt-4 text-sm text-on-surface-variant">
                Generando código QR…
              </p>
            )}

            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex min-h-11 items-center break-all text-sm text-primary-fixed-dim underline underline-offset-2 hover:text-white"
            >
              {publicUrl}
            </a>

            <div className="mt-4 flex w-full flex-col gap-2">
              <a href={publicUrl} target="_blank" rel="noreferrer" className="btn btn-ghost w-full text-primary-fixed-dim">
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
                Abrir página pública
              </a>
              <button type="button" onClick={() => void copyLink()} className="btn btn-ghost w-full">
                <Share2 aria-hidden="true" className="h-4 w-4" />
                Copiar enlace
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-on-surface-variant">
              La vista pública se sirve desde <code className="text-[#d5dce4]">GET /p2p/{page.slug}</code>.
            </p>
          </aside>
        </div>
      )}

      <Modal
        open={confirmCancelOpen}
        onClose={() => {
          if (!statusMutation.isPending) setConfirmCancelOpen(false);
        }}
        title="Cancelar página P2P"
        description="La página dejará de estar disponible en su enlace público. Las donaciones ya registradas se conservan."
        size="sm"
      >
        <div className="space-y-5">
          {statusMutation.isError && (
            <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-[#ffd7d2]">
              {getApiErrorMessage(statusMutation.error, 'No pudimos cancelar la página.')}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setConfirmCancelOpen(false)} disabled={statusMutation.isPending} className="btn btn-ghost">
              Mantener activa
            </button>
            <button type="button" onClick={() => statusMutation.mutate('CANCELLED')} disabled={statusMutation.isPending} className="btn btn-danger">
              {statusMutation.isPending ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
              Cancelar página
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
