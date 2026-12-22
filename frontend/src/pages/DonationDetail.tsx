import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  HandHeart,
  Link2,
  Loader2,
  Repeat,
  XCircle,
} from 'lucide-react';
import client from '../api/client';
import { TransitionLink } from '../components/TransitionLink';
import { Badge, ErrorState, InfoNotice, LoadingState, PageHeader, type BadgeTone } from '../components/ui/Primitives';
import { RecurringControls } from '../components/ui/RecurringControls';
import {
  donationStatusLabel,
  formatCLP,
  formatDateTime,
  getApiErrorMessage,
  isRecurringDonation,
  recurringStatusLabel,
  sourceTypeLabel,
  type DonationForAdmin,
} from '../lib/admin';
import { useToast } from '../lib/toast';

type DonationDetailData = DonationForAdmin & {
  member?: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string | null;
    rut?: string | null;
    status?: string;
  } | null;
  campaign?: { name: string; description?: string | null } | null;
};

const statusTone = (status: string): BadgeTone => {
  if (status === 'SUCCEEDED') return 'success';
  if (status === 'PENDING') return 'warning';
  if (status === 'FAILED') return 'danger';
  return 'neutral';
};

const statusIcon = (status: string) => {
  if (status === 'SUCCEEDED') return CheckCircle2;
  if (status === 'FAILED') return XCircle;
  return Clock;
};

export const DonationDetail: React.FC = () => {
  const { donationId } = useParams<{ donationId: string }>();
  const { showToast } = useToast();
  const [downloading, setDownloading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const donationQuery = useQuery<DonationDetailData>({
    queryKey: ['donation', donationId],
    queryFn: async () => (await client.get<DonationDetailData>(`/donations/${donationId}`)).data,
    enabled: Boolean(donationId),
  });

  const downloadReceipt = async () => {
    if (!donationId) return;
    setDownloading(true);
    setReceiptError(null);
    try {
      const response = await client.get(`/donations/${donationId}/receipt`, { responseType: 'blob' });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `recibo-${donationId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('Recibo PDF descargado.');
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      setReceiptError(
        status === 404
          ? 'El recibo no está disponible para este usuario. El backend exige que el correo de la sesión coincida con un miembro de la organización y que la donación tenga un donante asociado; la descarga para administradores queda pendiente en PIN-122.'
          : getApiErrorMessage(error, 'No pudimos descargar el recibo PDF. Inténtalo de nuevo.'),
      );
    } finally {
      setDownloading(false);
    }
  };

  if (donationQuery.isLoading) {
    return <LoadingState label="Cargando detalle de la donación…" />;
  }

  if (donationQuery.isError || !donationQuery.data) {
    return (
      <div className="space-y-6">
        <TransitionLink
          to="/dashboard/donations"
          direction="back"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim hover:text-white"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Volver a donaciones
        </TransitionLink>
        <ErrorState
          message="No pudimos cargar la donación. Revisa el enlace e inténtalo de nuevo."
          onRetry={() => void donationQuery.refetch()}
        />
      </div>
    );
  }

  const donation = donationQuery.data;
  const donorName = donation.member ? `${donation.member.firstName} ${donation.member.lastName}` : 'Donante anónimo';
  const recurring = isRecurringDonation(donation);
  const StatusIcon = statusIcon(donation.status);

  return (
    <div className="space-y-8">
      <TransitionLink
        to="/dashboard/donations"
        direction="back"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-primary-fixed-dim transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Volver a donaciones
      </TransitionLink>

      <PageHeader
        eyebrow="Detalle de donación"
        title={formatCLP(donation.amount)}
        description={`${donorName} · ${formatDateTime(donation.createdAt)}`}
        accent="primary"
      >
        <button type="button" onClick={() => void downloadReceipt()} disabled={downloading} className="btn btn-primary">
          {downloading ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Download aria-hidden="true" className="h-4 w-4" />}
          {downloading ? 'Generando recibo…' : 'Descargar recibo PDF'}
        </button>
      </PageHeader>

      {receiptError && (
        <p role="alert" className="rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm leading-relaxed text-[#ffd7d2]">
          {receiptError}
        </p>
      )}

      <InfoNotice title="Comprobante PDF">
        El recibo se solicita a <code className="text-[#d5dce4]">GET /donations/{donation.id}/receipt</code>. El backend actual restringe la descarga a donantes cuyo correo coincide con un miembro de la organización.
      </InfoNotice>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="donation-summary-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-primary-fixed-dim">Resumen</p>
              <h2 id="donation-summary-title" className="mt-1 font-headline text-xl font-semibold text-white">
                Datos de la donación
              </h2>
            </div>
            <Badge tone={statusTone(donation.status)} icon={StatusIcon}>
              {donationStatusLabel(donation.status)}
            </Badge>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <dt className="text-xs text-on-surface-variant">Donante</dt>
              <dd className="mt-1.5 font-medium text-white">{donorName}</dd>
              {donation.member?.email && <dd className="mt-1 break-all text-sm text-on-surface-variant">{donation.member.email}</dd>}
              {donation.member?.phone && <dd className="mt-1 text-sm text-on-surface-variant">{donation.member.phone}</dd>}
              {donation.member?.rut && <dd className="mt-1 text-sm text-on-surface-variant">RUT {donation.member.rut}</dd>}
            </div>

            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <dt className="text-xs text-on-surface-variant">Monto</dt>
              <dd className="mt-1.5 font-headline text-2xl font-semibold tabular-nums text-white">{formatCLP(donation.amount)}</dd>
              <dd className="mt-1 text-sm text-on-surface-variant">Moneda: {donation.currency || 'CLP'}</dd>
            </div>

            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <dt className="text-xs text-on-surface-variant">Fecha de creación</dt>
              <dd className="mt-1.5 flex items-center gap-2 font-medium text-white">
                <Calendar aria-hidden="true" className="h-4 w-4 text-on-surface-variant" />
                {formatDateTime(donation.createdAt)}
              </dd>
              {donation.updatedAt && <dd className="mt-1 text-xs text-on-surface-variant">Actualizada: {formatDateTime(donation.updatedAt)}</dd>}
            </div>

            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
              <dt className="text-xs text-on-surface-variant">Origen</dt>
              <dd className="mt-1.5 font-medium text-white">{sourceTypeLabel(donation.sourceType)}</dd>
              <dd className="mt-1 text-sm text-on-surface-variant">Campaña: {donation.campaign?.name || 'Aporte general'}</dd>
              {donation.p2pPage && (
                <dd className="mt-1 flex items-center gap-1.5 text-sm text-on-surface-variant">
                  <Link2 aria-hidden="true" className="h-3.5 w-3.5" />
                  Página P2P: {donation.p2pPage.title}
                </dd>
              )}
            </div>
          </dl>

          <dl className="mt-6 space-y-3 border-t border-white/[0.07] pt-5 text-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
              <dt className="text-on-surface-variant">Identificador de donación</dt>
              <dd className="break-all font-mono text-xs text-[#d5dce4]">{donation.id}</dd>
            </div>
            {donation.gatewayRef && (
              <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="text-on-surface-variant">Referencia de pasarela</dt>
                <dd className="break-all font-mono text-xs text-[#d5dce4]">{donation.gatewayRef}</dd>
              </div>
            )}
            {donation.captureId && (
              <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="text-on-surface-variant">Capture ID</dt>
                <dd className="break-all font-mono text-xs text-[#d5dce4]">{donation.captureId}</dd>
              </div>
            )}
            {donation.subscriptionId && (
              <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="text-on-surface-variant">Suscripción</dt>
                <dd className="break-all font-mono text-xs text-[#d5dce4]">{donation.subscriptionId}</dd>
              </div>
            )}
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            {donation.campaignId && (
              <TransitionLink to={`/dashboard/campaigns/${donation.campaignId}`} direction="forward" className="btn btn-ghost">
                <HandHeart aria-hidden="true" className="h-4 w-4" />
                Ver campaña
              </TransitionLink>
            )}
            {donation.campaignId && donation.p2pPageId && (
              <TransitionLink
                to={`/dashboard/campaigns/${donation.campaignId}/p2p/${donation.p2pPageId}`}
                direction="forward"
                className="btn btn-ghost"
              >
                <Link2 aria-hidden="true" className="h-4 w-4" />
                Ver página P2P
              </TransitionLink>
            )}
          </div>
        </section>

        <aside className="space-y-6">
          {recurring && (
            <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="donation-recurring-title">
              <div className="mb-4 flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-fixed-dim">
                  <Repeat aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="donation-recurring-title" className="font-headline text-xl font-semibold text-white">
                    Suscripción recurrente
                  </h2>
                  <p className="mt-1 text-sm text-on-surface-variant">
                    Estado actual: {recurringStatusLabel(donation.recurringStatus)}
                  </p>
                </div>
              </div>
              <RecurringControls donationId={donation.id} currentStatus={donation.recurringStatus} />
              <p className="mt-4 text-xs leading-relaxed text-on-surface-variant">
                Los cambios se envían a <code className="text-[#d5dce4]">PATCH /donations/recurring/:id</code> con el estado elegido.
              </p>
            </section>
          )}

          <section className="panel rounded-2xl p-5 sm:p-7" aria-labelledby="donation-file-title">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                <FileText aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h2 id="donation-file-title" className="font-headline text-lg font-semibold text-white">
                  Comprobante
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
                  Descarga el recibo oficial en PDF generado por el backend para esta donación.
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void downloadReceipt()} disabled={downloading} className="btn btn-ghost mt-4 w-full">
              {downloading ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Download aria-hidden="true" className="h-4 w-4" />}
              {downloading ? 'Generando recibo…' : 'Descargar recibo PDF'}
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
};
