// Pagos en línea apagados por defecto. Activar solo cuando la pasarela real
// esté configurada, verificada y habilitada para la organización.
export const PAYMENTS_ENABLED = import.meta.env.VITE_PAYMENTS_ENABLED === 'true';

export const PAYMENTS_DISABLED_MESSAGE =
  'Esta campaña todavía no recibe donaciones en línea.';
