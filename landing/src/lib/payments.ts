// Pagos en línea apagados por defecto. Activar solo cuando la pasarela real
// esté configurada, verificada y habilitada para la organización.
export const PAYMENTS_ENABLED = process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === 'true';

export const PAYMENTS_DISABLED_MESSAGE =
  'Las donaciones en línea no están disponibles por ahora. Si quieres aportar, contáctanos.';
