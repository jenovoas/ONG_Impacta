// Pagos en línea apagados por defecto. Activar solo cuando la pasarela real
// esté configurada, verificada y habilitada para la organización.
export const PAYMENTS_ENABLED = import.meta.env.VITE_PAYMENTS_ENABLED === 'true';

export const PAYMENTS_DISABLED_MESSAGE =
  'Esta campaña todavía no recibe donaciones en línea.';

const MERCADOPAGO_HOST_RE = /^([a-z0-9-]+\.)*mercadopago\.[a-z]{2,}(\.[a-z]{2,})?$/i;

export function isMercadoPagoCheckoutUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      MERCADOPAGO_HOST_RE.test(url.hostname)
    );
  } catch {
    return false;
  }
}
