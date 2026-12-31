import { describe, expect, it } from 'vitest';
import { isMercadoPagoCheckoutUrl } from './payments';

describe('isMercadoPagoCheckoutUrl', () => {
  it('acepta solo HTTPS en dominios reales de Mercado Pago', () => {
    expect(isMercadoPagoCheckoutUrl('https://sandbox.mercadopago.com/checkout/v1/redirect?pref=1')).toBe(true);
    expect(isMercadoPagoCheckoutUrl('https://www.mercadopago.cl/checkout/v1/redirect?pref=1')).toBe(true);
    expect(isMercadoPagoCheckoutUrl('https://mercadopago.com/checkout/v1/redirect?pref=1')).toBe(true);
    expect(isMercadoPagoCheckoutUrl('https://www.mercadolibre.com/checkout')).toBe(true);
  });

  it('rechaza hosts parecidos o ajenos, protocolo http y credenciales embebidas', () => {
    expect(isMercadoPagoCheckoutUrl('https://mercadopago.evil.com/checkout')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('https://mercadopago.com.evil.com/checkout')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('https://notmercadopago.com/checkout')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('https://mercadolibre.com.evil.com/checkout')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('https://evil.example.com/checkout')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('http://sandbox.mercadopago.com/checkout')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('https://user:pass@sandbox.mercadopago.com/checkout')).toBe(false);
    expect(isMercadoPagoCheckoutUrl('no-es-url')).toBe(false);
  });
});
