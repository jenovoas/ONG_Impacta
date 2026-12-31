import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock3, Heart, LoaderCircle, XCircle } from 'lucide-react';
import client from '../api/client';

interface DonationStatusResponse {
  id: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  p2pSlug?: string;
}

export default function DonationResultPage() {
  const { donationId, signature } = useParams<{ donationId: string; signature: string }>();
  const hasParams = Boolean(donationId && signature);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['donation-result', donationId, signature],
    queryFn: async () =>
      (
        await client.get<DonationStatusResponse>(
          `/donations/mercadopago/status/${encodeURIComponent(donationId!)}/${encodeURIComponent(signature!)}`,
        )
      ).data,
    enabled: hasParams,
    retry: false,
  });

  let content: ReactNode;
  if (!hasParams || isError) {
    content = (
      <>
        <XCircle aria-hidden="true" className="mx-auto h-10 w-10 text-error" />
        <h1 className="mt-4 font-headline text-2xl font-semibold text-white">No pudimos verificar tu pago</h1>
        <p className="mt-3 text-on-surface-variant">
          No pudimos consultar el estado de tu pago. Intenta más tarde o contáctanos.
        </p>
      </>
    );
  } else if (isLoading) {
    content = (
      <>
        <LoaderCircle aria-hidden="true" className="mx-auto h-10 w-10 animate-spin text-primary" />
        <h1 className="mt-4 font-headline text-2xl font-semibold text-white">Consultando el estado de tu pago…</h1>
      </>
    );
  } else if (data?.status === 'SUCCEEDED') {
    content = (
      <>
        <CheckCircle2 aria-hidden="true" className="mx-auto h-10 w-10 text-secondary" />
        <h1 className="mt-4 font-headline text-2xl font-semibold text-white">¡Gracias por tu donación!</h1>
        <p className="mt-3 text-on-surface-variant">
          Mercado Pago confirmó tu pago y tu donación quedó registrada.
        </p>
      </>
    );
  } else if (data?.status === 'FAILED') {
    content = (
      <>
        <XCircle aria-hidden="true" className="mx-auto h-10 w-10 text-error" />
        <h1 className="mt-4 font-headline text-2xl font-semibold text-white">Mercado Pago no aprobó el pago</h1>
        <p className="mt-3 text-on-surface-variant">Puedes intentarlo nuevamente.</p>
      </>
    );
  } else {
    content = (
      <>
        <Clock3 aria-hidden="true" className="mx-auto h-10 w-10 text-tertiary" />
        <h1 className="mt-4 font-headline text-2xl font-semibold text-white">Pago en proceso</h1>
        <p className="mt-3 text-on-surface-variant">
          Mercado Pago todavía está procesando tu pago. Vuelve a abrir esta página más tarde para ver el resultado.
        </p>
      </>
    );
  }

  const isRejectedWithCampaign = data?.status === 'FAILED' && Boolean(data.p2pSlug);
  const actionTo = isRejectedWithCampaign
    ? `/p2p/${encodeURIComponent(data!.p2pSlug!)}`
    : '/';
  const actionLabel = isRejectedWithCampaign ? 'Intentar nuevamente' : 'Volver al inicio';

  return (
    <main className="grid min-h-screen place-items-center bg-surface-container-lowest px-5 py-10 text-on-surface">
      <section role="status" className="panel w-full max-w-lg rounded-3xl p-8 text-center">
        {content}
        <Link
          to={actionTo}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-2 font-semibold text-on-secondary"
        >
          <Heart aria-hidden="true" className="h-4 w-4" />
          {actionLabel}
        </Link>
      </section>
    </main>
  );
}
