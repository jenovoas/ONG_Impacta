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
- Frontend: sin variable de build; consulta `GET /p2p/:slug/payments` y muestra
  el formulario mínimo de donación solo si el servidor responde `{ enabled: true }`.
  Si no, muestra el aviso «Esta campaña todavía no recibe donaciones en línea.».

Contenido del archivo `0600` (nunca en git, logs, respuestas ni frontend):

```
MERCADOPAGO_ENV=sandbox
MERCADOPAGO_ACCESS_TOKEN=TEST-... o APP_USR-...
MERCADOPAGO_WEBHOOK_SECRET=<mínimo 16 caracteres>
```

El backend se niega a llamar a Mercado Pago si el archivo no tiene permisos
restringidos, si `MERCADOPAGO_ENV` no es `sandbox`, si el token no empieza con
`TEST-` ni con `APP_USR-`, o si parece placeholder. El prefijo no basta para
confiar en la credencial: antes de crear cualquier preferencia o de consultar
un pago, el cliente llama a `GET /users/me` con ese token y solo acepta la
cuenta si la respuesta es un objeto JSON cuyo campo `tags` sea un arreglo que
contenga exactamente `"test_user"`. Si `/users/me` falla, responde error o no
trae `test_user`, no se hace ninguna otra llamada (`/checkout/preferences` ni
`/v1/payments/{id}`) y el servicio responde error seguro
(`503 PAYMENTS_UNAVAILABLE` en creación/webhook). Un `APP_USR-` o `TEST-` de
una cuenta productiva (sin `test_user`) queda rechazado.

El resultado de la verificación se guarda en memoria del proceso asociado a
una huella SHA-256 del token (nunca el token en claro), de modo que no se
repite `/users/me` para la misma huella. No se registran tokens ni la respuesta
cruda de Mercado Pago. No hay llamadas ni cobros reales.

### Cuenta de prueba, `/users/me`, `init_point` y cuenta compradora

Verificado contra la documentación oficial (Chile/MLC, 2026-12-31):

- **Campo de `/users/me` que indica cuenta de prueba:** el campo es `tags`
  (`string[]`) y la cuenta de prueba trae `"test_user"` en ese arreglo
  (ejemplo oficial: `"tags": ["normal", "test_user", "user_info_verified"]`).
  La misma API se documenta en
  <https://developers.mercadolibre.com.ar/es_ar/usuarios-y-aplicaciones>
  (`/users` y `/users/me`) y el SDK oficial de Node tipa
  `UserResponse.tags?: string[]`
  (<https://github.com/mercadopago/sdk-nodejs/blob/master/src/clients/user/get/types.ts>).
  No hay un campo booleano `test_user` documentado. Criterio estricto aplicado:
  solo es cuenta de prueba si `Array.isArray(tags)` y contiene el string exacto
  `"test_user"`; cualquier otra forma se rechaza.
- **Prefijo del Access Token de prueba:** la guía oficial de Checkout Pro
  (Preferences) indica que la cuenta vendedora de prueba se crea
  automáticamente al crear la aplicación y que su Access Token de prueba
  empieza con `APP_USR` (el mismo prefijo que producción). Fuente:
  <https://www.mercadopago.cl/developers/es/docs/checkout-pro-preferences/test-accounts>
  y <https://www.mercadopago.cl/developers/es/docs/your-integrations/credentials>.
  Por eso se aceptan `TEST-` y `APP_USR-` en sandbox, pero ambos se validan
  siempre con `/users/me`.
- **URL de inicio a abrir:** con cuenta vendedora de prueba se debe abrir
  `init_point`, no `sandbox_init_point`. La referencia oficial de
  `POST /checkout/preferences` documenta `sandbox_init_point` como «Do not use
  this parameter. For integration testing, use init_point.» Fuente:
  <https://www.mercadopago.cl/developers/en/reference/online-payments/checkout-pro-preferences/create-preference/post>.
  El backend valida `init_point` contra dominios reales de Mercado Pago
  (`mercadopago.com`, `mercadopago.cl`, `mercadolibre.com` y subdominios).
- **Cuenta compradora de prueba:** sí hace falta para simular la compra. La
  guía oficial de cuentas de prueba de Checkout Pro (Preferences) dice: «To
  perform the test, you must have at least two accounts: Seller ... Buyer:
  account required to test the purchase process». La cuenta vendedora es la
  que configura la aplicación y sus credenciales de prueba (se crea
  automáticamente); la compradora se usa para iniciar sesión y pagar en
  `init_point`, con tarjetas de prueba o saldo ficticio, y ambas deben ser del
  mismo país. Fuente:
  <https://www.mercadopago.cl/developers/es/docs/checkout-pro-preferences/test-accounts>
  (nota: la página genérica de cuentas de prueba
  <https://www.mercadopago.cl/developers/es/docs/your-integrations/test/accounts>
  aclara que las credenciales de prueba de la aplicación bastan para validar la
  integración y que las cuentas de prueba se usan cuando hay que simular un
  participante; para Checkout Pro Preferences la guía pide el par vendedor +
  comprador).

## Contrato de rutas

- `POST /donations` (autenticado): crea la donación local `PENDING` con
  `gatewayRef=local_<uuid>`. Con pagos apagados o credenciales no válidas no
  devuelve `paymentUrl` ni llama a Mercado Pago. Con pagos activos por
  organización y credenciales `TEST-` o `APP_USR-` cuya cuenta se confirmó
  como `test_user` en `GET /users/me` crea una preferencia de Checkout Pro
  (`items` CLP entero, cantidad 1, `external_reference=id` de la donación,
  `payer.email` si viene, `notification_url`, `back_urls`) y devuelve
  `init_point` validado contra dominios reales de Mercado Pago
  (`mercadopago.com`, `mercadopago.cl`, `mercadolibre.com` y sus subdominios;
  mismo criterio que `pinguinoseguro_web`). Rechaza hosts como
  `mercadopago.evil.com`. Si `/users/me` falla o no confirma `test_user`,
  responde `503 PAYMENTS_UNAVAILABLE` sin crear preferencia.
- `POST /p2p/:slug/donations` (público, UI mínima): crea la donación para una
  página P2P activa y devuelve **solo** `{ paymentUrl }` (nunca la fila interna
  con `organizationId` ni otros ids). Si los pagos están apagados (flag global,
  organización o credenciales no válidas) responde `503 PAYMENTS_UNAVAILABLE`
  sin crear ninguna fila. Hereda el rate limit global de la app: **30 req/min
  por IP real** (`ThrottlerGuard` global, sin `@Throttle` específico).
  Cuerpo `{ amount, payerEmail? }`.
- `GET /p2p/:slug/payments` (público): `{ enabled: boolean }` para la UI.
- `POST /donations/mercadopago/webhook` (público, 200): verifica `x-signature`
  (`ts`/`v1`, HMAC-SHA256 sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`,
  comparación en tiempo constante); solo usa `data.id` para
  `GET /v1/payments/{id}` (previa verificación `/users/me` con caché por
  huella del token).
  Contrasta `external_reference`, `transaction_amount` entero y `currency_id=CLP`.
  Idempotente: un aviso repetido responde 200 con `duplicate: true` sin duplicar
  contadores; firma inválida 401; no coincidencia 422; sin secreto 503.
- `GET /donations/mercadopago/return/:donationId/:signature` (público):
  `back_url` firmada con HMAC propia; consulta `GET /v1/payments/{id}` si hay
  `payment_id`/`collection_id` o `captureId`, aplica el estado y redirige a
  `/pago/resultado/:donationId/:signature`.
- `GET /donations/mercadopago/status/:donationId/:signature` (público, firmado):
  devuelve `{ id, status }` local (y `p2pSlug` si la donación pertenece a una
  página P2P activa) sin confiar en parámetros de la URL.
- Frontend `/pago/resultado/:donationId/:signature`: muestra éxito, fallo o
  pendiente según el endpoint firmado, nunca según query params. En rechazo, el
  botón principal «Intentar nuevamente» vuelve a `/p2p/:p2pSlug` para reintentar
  en la campaña.

La confirmación reutiliza `DonationsService.confirmDonation` (transacción
`Serializable`) que actualiza contadores de campaña y página P2P una sola vez.
Un pago rechazado/cancelado queda `FAILED` sin sumar; un reintento crea una
donación nueva. Si en la misma preferencia un aviso `rejected` deja la donación
`FAILED` y luego llega un `approved` verificado con otro id de pago, la donación
pasa a `SUCCEEDED` y suma los contadores una sola vez. En cambio, un
`rejected`/`cancelled` posterior a un `SUCCEEDED` nunca baja el estado.

## Requisito de activación antes de cobrar de verdad

**Pendiente bloqueante para producción:** los estados de Mercado Pago
`refunded` (reembolso) y `charged_back` (contracargo) hoy se ignoran en la
reconciliación; una donación reembolsada o con contracargo seguiría `SUCCEEDED`
y sumada en los contadores de campaña/P2P. Antes de habilitar cobros reales
(`MERCADOPAGO_ENV=production` o token de producción/cuenta sin `test_user`)
se debe implementar la reversión auditada (por ejemplo estado local
`REFUNDED`/`REVERSED` o `FAILED` con motivo, y decremento transaccional de
contadores sin doble descuento por avisos repetidos). La Parte 1 en modo
prueba no lo implementa.

## Despliegue y proxy (Fenix)

- `infrastructure/fenix/compose.fenix.yaml` monta en solo lectura el directorio
  de claves `IMPACTA_MERCADOPAGO_SECRETS_DIR` (por defecto
  `/etc/impacta/mercadopago` en host) en `/etc/impacta/mercadopago`.
- Las variables de pago se leen del archivo estable
  `/etc/impacta/payments.env` declarado como `env_file` con `required: false`
  en el servicio `backend` (fuera de `/opt/impacta/releases/<sha>/`). Si el
  archivo no existe, el backend arranca con pagos apagados por defecto.
  Formato `KEY=VALUE` (nunca claves de Mercado Pago, solo configuración):
  ```
  PAYMENTS_ENABLED=false
  MERCADOPAGO_ENV_FILE=/etc/impacta/mercadopago/mercadopago.env
  MERCADOPAGO_ENABLED_ORGS=
  PAYMENTS_API_PUBLIC_URL=
  MERCADOPAGO_WEBHOOK_URL=
  ```
  `scripts/release.sh` y `rollback_release` solo escriben los pins
  `IMPACTA_FRONTEND_IMAGE`/`IMPACTA_BACKEND_IMAGE` en
  `/opt/impacta/releases/<sha>/.env` (y el `.env` del compose activo al volver);
  nunca tocan `/etc/impacta/payments.env`. Verificado con `docker compose config`
  y con la prueba de stubs de `scripts/release.test.sh`.
- El backend corre como `USER 10001:10001` (`backend/Dockerfile`). El archivo
  de claves debe ser propiedad de uid/gid `10001:10001` en el host y modo
  `0600` (`chown 10001:10001`, `chmod 0600`); si el uid no coincide el backend
  lo rechaza y queda apagado.
- Los nginx de `infrastructure/fenix/nginx.conf` e
  `infra/nginx/impacta.pinguinoseguro.cl.conf` reenvían `X-Request-Id` con
  `proxy_set_header X-Request-Id $http_x_request_id;`, sin generarlo ni
  reemplazarlo, porque `x-request-id` forma parte del manifest de firma del
  webhook de Mercado Pago. No se debe añadir un proxy que lo sobrescriba.
