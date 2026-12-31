import { useState, type FormEvent } from 'react';
import { Heart, LoaderCircle } from 'lucide-react';
import client from '../api/client';
import { isMercadoPagoCheckoutUrl } from '../lib/payments';

const START_ERROR =
  'No pudimos iniciar el pago en línea por un problema técnico. Intenta más tarde o contáctanos.';

export interface P2PDonationFormProps {
  slug: string;
}

export function P2PDonationForm({ slug }: P2PDonationFormProps) {
  const [amount, setAmount] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const parsedAmount = Number(amount);
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount < 1) {
      setError('Ingresa un monto entero en CLP mayor que cero.');
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Ingresa un correo válido o déjalo vacío.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await client.post<{ paymentUrl?: string }>(
        `/p2p/${encodeURIComponent(slug)}/donations`,
        {
          amount: parsedAmount,
          ...(trimmedEmail ? { payerEmail: trimmedEmail } : {}),
        },
      );
      const paymentUrl = response.data?.paymentUrl;
      if (!paymentUrl || !isMercadoPagoCheckoutUrl(paymentUrl)) {
        setError(START_ERROR);
        return;
      }
      window.location.assign(paymentUrl);
    } catch {
      setError(START_ERROR);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="panel rounded-3xl p-6 sm:p-8" aria-labelledby="p2p-donate-title">
      <div className="flex items-center gap-3">
        <Heart aria-hidden="true" className="h-5 w-5 text-secondary" />
        <h2 id="p2p-donate-title" className="font-headline text-xl font-semibold text-white">
          Donar en línea
        </h2>
      </div>
      <p className="mt-3 text-sm text-on-surface-variant">
        Serás redirigido a Mercado Pago para completar el pago de forma segura.
      </p>
      <form noValidate className="mt-4 space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <div>
          <label htmlFor="p2p-donation-amount" className="text-sm text-on-surface-variant">
            Monto a donar (CLP)
          </label>
          <input
            id="p2p-donation-amount"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-1 w-full rounded-xl border border-white/10 bg-surface-container-high px-3 py-2 text-white"
          />
        </div>
        <div>
          <label htmlFor="p2p-donation-email" className="text-sm text-on-surface-variant">
            Correo electrónico (opcional)
          </label>
          <input
            id="p2p-donation-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-xl border border-white/10 bg-surface-container-high px-3 py-2 text-white"
          />
        </div>
        {error && (
          <p role="alert" className="rounded-xl border border-error/30 bg-error/10 p-3 text-sm text-error">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-2 font-semibold text-on-secondary disabled:opacity-60"
        >
          {submitting && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />}
          Donar con Mercado Pago
        </button>
      </form>
    </section>
  );
}
