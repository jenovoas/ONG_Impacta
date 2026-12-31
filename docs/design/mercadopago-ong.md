# Mercado Pago en modo prueba para ONG Impacta (PIN-140)

Fecha: 2026-12-31. Rama: `forja/pin-140-ong-mp-diseno` (base `896e7c5`).
Alcance de este documento: diseño corto y Parte 3 (mensaje del sitio con pagos
apagados). **No** implementa las Partes 1 ni 2, no usa claves reales ni de
prueba y no realiza llamadas de red.

## 1. Estado actual verificado en el árbol

- `backend/src/modules/donations/donations.service.ts:103` genera
  `gatewayRef = "mock_ref_..."` y `:112` devuelve
  `paymentUrl = `${APP_PUBLIC_URL}/pay/${gatewayRef}``. No existe pasarela real.
- `frontend/src/App.tsx:109` redirige cualquier ruta desconocida (`*`) a `/`;
  no hay ruta `/pay`, por lo que ese enlace no cobra y termina en la landing.
- `landing/src/app/page.tsx:8` (Next.js de referencia) se mantiene igual que
  en `main`: habla a organizaciones que evalúan la plataforma y no es una
  pantalla de donante.
- `frontend/src/pages/LandingPage.tsx:270-272` se mantiene igual que en
  `main`: es la landing para organizaciones y conserva su texto de módulo; no
  se modificó en esta Parte 3.
- `frontend/src/pages/P2PPublicPage.tsx` no tenía botón de donar ni enlace de
  pago; ahora muestra el aviso de pagos apagados (`:118`).
- `frontend/src/pages/PortalDonante.tsx` solo muestra historial, recibos y
  gestión de recurrencias (`:188`); no ofrece donar ni pagar.
- No hay botón público "Donar" ni llamada frontend que use `paymentUrl`.
- `nextChargeAt` se escribe en `subscriptions.service.ts:152,184` y solo lo lee
  una prueba (`subscriptions.service.spec.ts:91`); ningún flujo de cobro lo
  consume todavía.

## 2. Alcance por partes

### Parte 1 — Donación única (pendiente de implementar)

1. Mantener `POST /donations` creando una donación local `PENDING` y un
   `gatewayRef`/referencia local únicos; no marcar nada como pagado al crear.
2. Con la bandera de pagos activa para la organización y credenciales de
   prueba válidas, crear una preferencia de **Checkout Pro** de Mercado Pago
   (`POST /checkout/preferences`) con `items` (título, cantidad 1, CLP entero),
   `payer.email`, `external_reference = id de la donación`, `notification_url`
   y `back_urls`. Devolver al frontend la URL de inicio de MP
   (`init_point`; no usar `sandbox_init_point`, validar host
   `*.mercadopago.*`).
   Mientras la bandera esté apagada no se devuelve `paymentUrl` ni se llama a
   MP.
3. El retorno del navegador y el webhook son solo disparadores: el estado se
   consulta siempre en `GET /v1/payments/{id}` y se contrasta
   `external_reference`, `transaction_amount` y `currency_id` antes de
   confirmar. Al confirmar, reutilizar la lógica transaccional existente de
   confirmación de donación y actualización de contadores de campaña/P2P.
4. Si MP rechaza o cancela, dejar la donación en `FAILED` (o el estado local
   definido) sin sumar al total recaudado; permitir reintentar con un pago
   nuevo sin duplicar el anterior.

### Parte 2 — Aporte mensual con Suscripciones de Mercado Pago (pendiente)

Objetivo: crear, pausar, reanudar y cancelar desde `/portal`, cerrando el
alcance de PR #38 sin duplicar lógica.

1. **Crear**: crear la `RecurringSubscription` local en estado pendiente de
   autorización (no `ACTIVE` todavía) y un `POST /preapproval` de MP sin plan
   asociado, con `reason`, `external_reference = id de suscripción`,
   `payer_email`, `back_url` y `auto_recurring` en CLP entero. Mapear las
   frecuencias de Impacta a meses (mensual = 1; trimestral/anual = 3/12,
   confirmar soporte exacto con la documentación oficial antes de habilitar).
   Devolver la URL de autorización de MP; el portal nunca ve PAN/CVV.
2. **Activar**: solo pasar a `ACTIVE` cuando `GET /preapproval/{id}` devuelva
   `authorized` y `external_reference` coincida con la suscripción local.
3. **Pausar / reanudar / cancelar**: las acciones de `/portal` (PR #38) llaman
   primero a la pasarela y actualizan la suscripción local y sus donaciones
   solo si MP confirma. El adaptador revisado solo implementa cancelación
   (`PUT /preapproval/{id}` con `{"status":"cancelled"}`); pausa y reanudación
   requieren extender el adaptador y verificar el valor exacto del contrato
   oficial de MP antes de programar.
4. **Cobros recurrentes**: los webhooks `subscription_preapproval` y
   `subscription_authorized_payment` disparan una reconciliación contra
   `GET /preapproval/{id}` y
   `GET /authorized_payments/search?preapproval_id=...` (paginado). Cada pago
   autorizado aprobado se registra como una donación local una sola vez,
   usando una referencia de proveedor estable (`invoice:<authorizedPaymentId>`
   o equivalente) y validando monto/moneda. Un pago rechazado o cancelado no
   suma al total; una suscripción cancelada no se reanuda sola.

### Parte 3 — Aviso en la página pública de recaudación (P2P) (implementado aquí)

Mientras `PAYMENTS_ENABLED` sea `false` (valor por defecto), la página pública
que ve un donante no ofrece donar o pagar con un enlace que no cobra. Texto
final aplicado, exacto:

> **Esta campaña todavía no recibe donaciones en línea.**

Las landings (`frontend/src/pages/LandingPage.tsx` y `landing/`) hablan a
organizaciones que evalúan la plataforma, no a donantes; se dejaron
exactamente como en `main` y no se tocaron en este PR. `landing/src/lib/payments.ts`
y la bandera de landing se eliminaron.

Dónde quedó:

- `frontend/src/lib/payments.ts`: `PAYMENTS_DISABLED_MESSAGE` con el texto
  exacto y `isMercadoPagoCheckoutUrl` para validar dominios reales de Mercado
  Pago. No existe bandera de build en el frontend (se eliminó la variable
  `VITE_*` de pagos); el estado se consulta al backend.
- `frontend/src/components/PaymentsUnavailableNotice.tsx`: muestra el aviso
  cuando los pagos están apagados; si `GET /p2p/:slug/payments` responde
  `{ enabled: true }` la página muestra el formulario de donación.
- `frontend/src/pages/P2PPublicPage.tsx:118`: único lugar donde se muestra el
  aviso, en la página pública de recaudación que sí ve un donante, que antes
  no tenía botón de pago. El estado de pagos se consulta al backend con
  `GET /p2p/:slug/payments` (no con variable de entorno del frontend).
- `frontend/src/pages/PortalDonante.tsx`: revisado; no ofrece botón/enlace de
  pago, por lo que no se le agregó un CTA.
- `frontend/src/App.tsx`: sin ruta `/pay`; no se agrega ninguna mientras los
  pagos estén apagados.

Pruebas de la Parte 3 (sin red):

- `frontend/src/components/PaymentsUnavailableNotice.test.tsx`: bandera
  apagada por defecto, mensaje exacto visible sin enlaces y ocultamiento
  cuando se pasa `enabled`.
- `frontend/src/pages/P2PPublicPage.test.tsx`: verifica el aviso exacto y la
  ausencia de enlaces de pago en la página pública P2P.

## 3. Reutilización de `pinguinoseguro_web` (solo lectura)

El path indicado `/home/jnovoas/orca/workspaces/pinguinoseguro_web/flounder`
no existe en esta máquina. Se revisó en solo lectura el worktree
`/home/jnovoas/orca/workspaces/pinguinoseguro_web/pin307-terraform` (y la rama
remota equivalente del repo `pinguinoseguro_web`), que contiene el código de
pagos ya integrado. No se copió código a ciegas; se citan los archivos y
decisiones a adaptar:

- `services/payments/config.ts` (`getMercadoPagoConfig` línea 49,
  `buildConfiguredGateways` línea 104): valida credenciales desde variables de
  entorno, rechaza marcadores tipo `CHANGEME`/placeholders, exige secreto de
  webhook de al menos 16 caracteres y deja la pasarela oculta si falta la
  credencial. Reutilizar el criterio, adaptado a `Organization`/flag de ONG.
- `services/payments/mercadopago.ts`:
  - `verifyMercadoPagoSignature` (línea 167): HMAC-SHA256 con manifest
    `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, normalización de
    `data.id` alfanumérico a minúsculas y comparación `timingSafeEqual`.
  - `createCheckout` (línea 343) y `fetchPaymentStatus` (línea 372): Checkout
    Pro y consulta de pago; validación de URL de redirección contra hosts de
    Mercado Pago.
  - `createSubscriptionCheckout` (línea 397), `fetchSubscriptionStatus`
    (línea 480) y `cancelSubscription` (línea 495): preapproval, consulta de
    autorización/cobros y cancelación confirmada.
  - `parseWebhookEvent` / `resolveSubscriptionResourceId`: usa solo `data.id`
    del aviso para consultar la API; nunca confía en el cuerpo.
- `app/api/payments/webhooks/mercadopago/events/route.ts`: ruta de webhook
  genérico que verifica firma y delega en el servicio. Complementar con
  `app/api/payments/webhooks/mercadopago/[paymentId]/[signature]/route.ts`
  para avisos ligados a un checkout firmado.
- `services/payments/service.ts`: `handlePaymentNotification` (línea 1103) y
  `reconcilePayment` (línea 1146) contrastan monto/moneda/referencia y solo
  confirman tras consultar la pasarela; `handleProviderEventNotification`
  (línea 1400) y `reconcileSubscriptionWithGateway` (línea 1497) manejan
  eventos y cobros recurrentes con deduplicación por referencia de proveedor;
  `cancelSubscriptionForTenant` (línea 648) solo guarda `cancelled` si MP
  confirma.
- `services/payments/repository.ts`: `findPaymentByProviderReference`
  (línea 450), `createPaymentIfAbsent` (inserción con `onConflictDoNothing`),
  `updatePayment` (transición condicional por estados permitidos, línea 509)
  y `updateSubscription` (línea 617). Son el patrón de idempotencia y
  transiciones seguras a replicar con Prisma en Impacta.
- `docs/api/payments.md:715-801`: contrato oficial resumido de Checkout Pro,
  preapproval, credenciales de prueba de mensualidades (cuenta vendedora y
  compradora de prueba) y notificaciones.
- Pruebas de referencia sin red:
  `__tests__/services/mercadopagoGateway.test.ts`,
  `__tests__/services/paymentsMercadoPago.test.ts` y
  `__tests__/api/payments-mercadopago-routes.test.ts` (dobles de `fetch` y
  firmas HMAC locales).

Diferencias que no deben copiarse a ciegas: `pinguinoseguro_web` es un portal
multi-tenant con tablas `billing_*` propias; Impacta ya tiene `Donation`,
`RecurringSubscription`, `Member`, `Organization`, webhook de donaciones con
`DonationWebhookEvent` y un portal `/portal`. Se adapta el patrón al modelo de
Impacta sin importar el repositorio ni duplicar tablas de cobros.

## 4. Configuración apagada por defecto y manejo de claves

- **Dos llaves**: (a) bandera global de despliegue apagada por defecto y
  (b) bandera por organización (por ejemplo columna/ajuste
  `paymentsEnabled=false` por defecto, activable solo para la organización que
  tenga cuenta de Mercado Pago). Sin ambas y sin credenciales válidas, no se
  registra la pasarela y no se ofrece pago.
- **Claves solo por archivo de entorno** del servidor (por ejemplo
  `~/.config/impacta/mercadopago.env` con permisos `0600`, fuera del repo).
  Nunca en git, logs, respuestas HTTP, mensajes, capturas ni frontend. Los
  logs solo pueden imprimir nombres de variables y longitudes.
- **Comprobación previa a la primera llamada**: exigir modo prueba explícito
  (`MERCADOPAGO_ENV=sandbox`), rechazar tokens vacíos o con forma de
  placeholder y no aceptar credenciales de producción. En sandbox el Access
  Token de prueba puede empezar con `TEST-` o `APP_USR-` (Checkout Pro crea la
  cuenta vendedora de prueba automáticamente y su credencial usa `APP_USR-`),
  pero el prefijo no basta: antes de crear preferencias o consultar pagos se
  debe comprobar con `GET /users/me` que la cuenta traiga `test_user` en
  `tags`, según confirma la documentación oficial (ver
  `docs/design/mercadopago-parte1.md`). Abortar antes de cualquier otra
  llamada HTTP si no se puede comprobar. Si falla la comprobación, no hay
  llamada a preferencias/pagos.
- **Sin cobros reales y sin red en pruebas**: todas las pruebas usan
  inyección de un `fetch` falso/dobles locales; el arranque con flag apagado o
  sin credenciales no importa SDKs ni llama a MP. No se usan claves de prueba
  en CI.

## 5. Seguridad

- **Firma del aviso de MP**: verificar `x-signature` (`ts`, `v1`) con
  HMAC-SHA256 sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` y
  comparación en tiempo constante; rechazar sin `x-request-id`, firma mal
  formada o secreto ausente. El aviso solo identifica un recurso: el estado se
  obtiene con `GET /v1/payments/{id}` o `GET /preapproval/{id}` usando el token
  del servidor. Para retornos del navegador, validar además la firma propia de
  la URL de retorno y no confiar en query params.
- **Idempotencia**: mismo evento/pago repetido no duplica donaciones ni sumas
  a contadores. Combinar (a) referencia única de proveedor para pagos
  (`external_reference` local y `providerReference`/`captureId` único),
  (b) registro de eventos con clave única por evento de proveedor (reutilizar
  `DonationWebhookEvent` con `(organizationId,eventId)` o equivalente),
  (c) transiciones condicionales `PENDING -> SUCCEEDED/FAILED` en transacción,
  y (d) para mensualidades, `invoice:<authorizedPaymentId>` como referencia
  única antes de crear/confirmar la donación. Una carrera concurrente debe
  resolverse por constraint/transacción, no por un `if` en memoria.
- **Contraste antes de marcar**: comparar `transaction_amount` entero CLP y
  `currency_id = CLP` contra la donación/suscripción local, y
  `external_reference` contra el id local. Si no coinciden, no marcar como
  pagado: registrar `failed`/revisión con código interno (`amount_mismatch`,
  `reference_mismatch`) y alertar sin exponer tokens. Para preapproval,
  contrastar también `external_reference` y `providerSubscriptionId`.
- **La base solo cambia si MP confirma**: crear primero en estado pendiente;
  webhook/retorno no escriben `SUCCEEDED`/`ACTIVE` por sí solos; primero se
  consulta a MP y se valida; recién entonces se actualiza la base y los
  contadores de campaña/P2P en una única transacción. Una cancelación local
  solo se guarda si MP confirma `cancelled`.
- **Qué se dice al donante si falla** (mensajes claros, sin datos internos ni
  promesas falsas):
  - Pago en proceso: "Estamos confirmando tu pago con Mercado Pago. Te
    avisaremos cuando se acredite."
  - Rechazado/fallido: "No pudimos confirmar tu pago. No se realizó ningún
    cargo. Puedes intentarlo nuevamente."
  - Cancelado: "El pago fue cancelado. No se realizó ningún cargo."
  - Error técnico antes de iniciar el pago: "No pudimos iniciar el pago en
    línea por un problema técnico. Intenta más tarde o contáctanos."
  - Nunca mostrar "pago exitoso" hasta que MP lo confirme y la base lo
    registre.

## 6. Qué falta para la primera llamada real y qué pedir a Max

Cuando el código de las Partes 1 y 2 esté listo y probado con dobles locales:

1. Implementar el módulo de pagos en backend (puerto/adaptador MP, servicio de
   reconciliación, webhook MP, configuración por entorno/organización) y la UI
   pública de donación en frontend.
2. Definir y aplicar migraciones aditivas para referencias de proveedor,
   estados pendientes/confirmados y configuración por organización; ajustar el
   contrato de `/subscriptions` de PR #38 para pausa/reanudación/cancelación
   confirmadas por MP.
3. Definir la URL pública HTTPS del webhook y las URLs de retorno; validar que
   el proxy `/api/` las exponga.
4. Pruebas unitarias con dobles de `fetch` (firma inválida, replay, monto
   alterado, moneda alterada, referencia ajena, concurrencia, cancelación no
   confirmada) y e2e sin red; CI verde.
5. **Claves de prueba a pedir a Max solo cuando el código esté listo** (nunca
   por chat, git ni logs; entrega por archivo de entorno fuera del repo):
   - `MERCADOPAGO_ENV=sandbox`.
   - `MERCADOPAGO_ACCESS_TOKEN` de prueba (`TEST-...` o `APP_USR-...`) de la
     aplicación de Mercado Pago para donación única, correspondiente a una
     cuenta con `test_user` verificable en `GET /users/me`.
   - `MERCADOPAGO_WEBHOOK_SECRET` del panel de Webhooks de la aplicación
     (mínimo 16 caracteres) y la URL pública HTTPS configurada para avisos.
   - Para Suscripciones: cuentas de prueba vendedora y compradora del mismo
     país, y `MERCADOPAGO_SUBSCRIPTIONS_ACCESS_TOKEN` de una aplicación creada
     dentro de la cuenta vendedora de prueba, más confirmación de que es una
     cuenta de prueba (no la cuenta real de la ONG).
   - Confirmación de la cuenta/organización de prueba y del correo de
     pruebas; sin claves de producción ni cobros reales.
