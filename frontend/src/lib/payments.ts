export const PAYMENTS_DISABLED_MESSAGE =
  'Esta campaña todavía no recibe donaciones en línea.';

// Mismo criterio que pinguinoseguro_web: solo dominios reales de Mercado Pago
// (mercadopago.com/cl y mercadolibre.com, con o sin subdominios).
const MERCADOPAGO_REDIRECT_HOST_RE = /(^|\.)(mercadopago\.(com|cl)|mercadolibre\.com)$/i;

export function isMercadoPagoCheckoutUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      MERCADOPAGO_REDIRECT_HOST_RE.test(url.hostname)
    );
  } catch {
    return false;
  }
}
