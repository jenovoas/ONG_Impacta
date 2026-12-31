# Mercado Pago Parte 1 — donación única (configuración y contrato)

Implementación de la Parte 1 del diseño `docs/design/mercadopago-ong.md`.
Las Partes 2 y 3 no se modifican.

## Configuración (apagada por defecto)

Variables de entorno del proceso (no secretas):

- `PAYMENTS_ENABLED=true` — interruptor global de despliegue; por defecto `false`.
- `MERCADOPAGO_ENABLED_ORGS=<id,slug,...>` — allowlist opcional de organizaciones,
  alternativa o complemento de `Organization.config.paymentsEnabled === true`.
- `MERCADOPAGO_ENV_FILE=/ruta/fuera/del/repo/mercadopago.env` — archivo de claves
  con permisos `0600` (por defecto `~/.config/impacta/mercadopago.env`).
- `APP_PUBLIC_URL` — base pública del sitio; por defecto `https://impacta.pinguinoseguro.cl`.
- `PAYMENTS_API_PUBLIC_URL` — base pública de la API detrás del proxy `/api`
  (por defecto `${APP_PUBLIC_URL}/api`).
- `MERCADOPAGO_WEBHOOK_URL` — override opcional de la URL pública del webhook.
- Frontend: `VITE_PAYMENTS_ENABLED=true` habilita el formulario mínimo de donación
  en la página P2P; por defecto `false` y se muestra el aviso de pagos apagados.

Contenido del archivo `0600` (nunca en git, logs, respuestas ni frontend):

```
MERCADOPAGO_ENV=sandbox
MERCADOPAGO_ACCESS_TOKEN=TEST-...
MERCADOPAGO_WEBHOOK_SECRET=<mínimo 16 caracteres>
```

El backend se niega a llamar a Mercado Pago si el archivo no tiene permisos
restringidos, si `MERCADOPAGO_ENV` no es `sandbox`, si el token no empieza con
`TEST-` o si parece placeholder. No hay llamadas ni cobros reales.

## Contrato de rutas

- `POST /donations` (autenticado): crea la donación local `PENDING` con
  `gatewayRef=local_<uuid>`. Con pagos apagados o credenciales no válidas no
  devuelve `paymentUrl` ni llama a Mercado Pago. Con pagos activos por
  organización y credenciales `TEST-` crea una preferencia de Checkout Pro
  (`items` CLP entero, cantidad 1, `external_reference=id` de la donación,
  `payer.email` si viene, `notification_url`, `back_urls`) y devuelve
  `sandbox_init_point` validado contra hosts `*.mercadopago.*`.
- `POST /p2p/:slug/donations` (público, UI mínima): misma creación para una
  página P2P activa; cuerpo `{ amount, payerEmail? }`.
- `GET /p2p/:slug/payments` (público): `{ enabled: boolean }` para la UI.
- `POST /donations/mercadopago/webhook` (público, 200): verifica `x-signature`
  (`ts`/`v1`, HMAC-SHA256 sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`,
  comparación en tiempo constante); solo usa `data.id` para `GET /v1/payments/{id}`.
  Contrasta `external_reference`, `transaction_amount` entero y `currency_id=CLP`.
  Idempotente: un aviso repetido responde 200 con `duplicate: true` sin duplicar
  contadores; firma inválida 401; no coincidencia 422; sin secreto 503.
- `GET /donations/mercadopago/return/:donationId/:signature` (público):
  `back_url` firmada con HMAC propia; consulta `GET /v1/payments/{id}` si hay
  `payment_id`/`collection_id` o `captureId`, aplica el estado y redirige a
  `/pago/resultado/:donationId/:signature`.
- `GET /donations/mercadopago/status/:donationId/:signature` (público, firmado):
  devuelve `{ id, status }` local sin confiar en parámetros de la URL.
- Frontend `/pago/resultado/:donationId/:signature`: muestra éxito, fallo o
  pendiente según el endpoint firmado, nunca según query params.

La confirmación reutiliza `DonationsService.confirmDonation` (transacción
`Serializable`) que actualiza contadores de campaña y página P2P una sola vez.
Un pago rechazado/cancelado queda `FAILED` sin sumar; un reintento crea una
donación nueva.
