# Backend de operación interna y pruebas P1 (PIN-122 / PIN-88)

Fecha: 2026-12-22. Rama: `forja/pin-122-backend-interno`.

Este documento describe el contrato implementado para cerrar las brechas del
panel administrativo (PIN-121) sin repetir lo ya entregado por PIN-124/125
(registro cerrado, jerarquía de roles, tenant desde el JWT, `JwtStrategy`
contra BD, webhook HMAC y rate limit/métricas).

## Reglas transversales

- Todas las rutas (salvo las públicas ya existentes, como `/auth/*` y `/p2p/:slug`)
  requieren JWT válido. El tenant efectivo sale siempre de `orgId` del usuario
  autenticado en BD; la cabecera `x-tenant-id` / `x-organization-id` nunca
  cambia de organización y un valor distinto responde `403`.
- Los DTO se validan con `ValidationPipe` global (`whitelist: true`,
  `forbidNonWhitelisted: true`, `transform: true`). Un campo no declarado
  responde `400`.
- Los recursos de otra organización responden `404` (no `403`) para no revelar
  existencia.
- SUPERADMIN pasa el guard de roles, pero sigue acotado al `orgId` de su JWT.
- No se integra ninguna pasarela real de pagos (ni Flow, Webpay ni Mercado
  Pago). Las suscripciones del portal son de autoservicio sin cobro real.
- No se versionan secretos nuevos.

## 1. Publicaciones (`/publications`)

Migración aditiva nueva: `20261222180000_add_publications`
(tabla `Publication`, índice único `(organizationId, slug)` y FK a
`Organization`/`User`). **No fue aplicada** en dev ni producción; se validó en
PostgreSQL efímero local y CI la aplicará con `prisma migrate deploy`.

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| GET | `/publications?status=&page=&pageSize=` | cualquier autenticado | Lista paginada por organización |
| POST | `/publications` | ADMIN, SUPERADMIN | Crea publicación con `authorId` del actor |
| GET | `/publications/:id` | cualquier autenticado | Detalle acotado a la organización |
| PATCH | `/publications/:id` | ADMIN, SUPERADMIN | Actualización parcial |

Respuesta normalizada:

```json
{
  "id": "uuid",
  "organizationId": "uuid",
  "title": "Título",
  "slug": "titulo",
  "summary": "Resumen o null",
  "content": "Contenido o null",
  "coverImageUrl": "https://... o null",
  "status": "DRAFT",
  "authorId": "uuid",
  "authorEmail": "autor@org.cl",
  "publishedAt": null,
  "createdAt": "2026-12-22T00:00:00.000Z",
  "updatedAt": "2026-12-22T00:00:00.000Z"
}
```

- `status` acepta `DRAFT | IN_REVIEW | PUBLISHED | ARCHIVED` (por defecto `DRAFT`).
- Al crear o pasar a `PUBLISHED`, si `publishedAt` estaba vacío se fija la fecha
  actual.
- Si `slug` se omite, se deriva del título; un slug explícito duplicado en la
  organización responde `409`.
- `GET /publications` devuelve `{ items, meta: { total, page, pageSize, totalPages } }`.
- `organizationId` en el cuerpo se rechaza con `400` por whitelist.

## 2. P2P

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| GET | `/campaigns/:id/p2p` | cualquier autenticado | Lista páginas P2P de la campaña y organización |
| GET | `/p2p-pages` | cualquier autenticado | Listado consolidado de páginas P2P de la organización |

Ambos incluyen en cada página los datos de la página, `member`
(`id, firstName, lastName, email`), `campaign` (`id, name, status`) y
`_count.donations`. Una campaña de otra organización responde `404`.
Se mantienen las rutas existentes `POST /campaigns/:id/p2p`,
`GET/PATCH /campaigns/:id/p2p/:pageId` y la pública `GET /p2p/:slug`.

## 3. Donantes

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| GET | `/donors` | SUPERADMIN, ADMIN, OPERATOR | Resumen consolidado por donante |
| GET | `/members/summary` | SUPERADMIN, ADMIN, OPERATOR | Alias del mismo resumen |

Cada elemento tiene el contrato:

```json
{
  "memberId": "uuid o null para anónimos",
  "name": "Nombre Apellido",
  "email": "socio@org.cl o null",
  "registeredCount": 2,
  "succeededCount": 1,
  "totalSucceeded": 25000,
  "recurringCount": 1,
  "lastDonationAt": "2026-12-10T10:00:00.000Z"
}
```

- `registeredCount`: todas las donaciones registradas del miembro.
- `succeededCount` / `totalSucceeded`: solo donaciones `SUCCEEDED`.
- `recurringCount`: donaciones con `recurringStatus`, `subscriptionId` o
  `sourceType = SUBSCRIPTION`.
- Las donaciones sin `memberId` se agrupan como `Donantes anónimos` con
  `memberId: null`.

## 4. Usuarios (`/users`)

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| PATCH | `/users/:id` | ADMIN, SUPERADMIN | Actualiza `role?` e `isActive?` |
| POST | `/users/:id/reset-password` | ADMIN, SUPERADMIN | Define nueva clave con bcrypt |
| POST | `/users` | ADMIN, SUPERADMIN | Alta validada; `password?` opcional con bcrypt; `409` si duplicado |

- Jerarquía vigente de PIN-124: ADMIN solo gestiona cuentas de rango
  estrictamente inferior y solo asigna OPERATOR/MEMBER/VIEWER; nunca escala a
  ADMIN ni SUPERADMIN (`403`). SUPERADMIN puede gestionar cualquier rol.
- `POST /users` acepta `{ email, password?, role?, isActive? }`. Si `password`
  viene (8..128 caracteres) se guarda `passwordHash` con bcrypt; si se omite la
  cuenta queda sin clave local. Email duplicado en la organización responde
  `409` (también ante carrera `P2002`).
- `POST /users/:id/reset-password` recibe `{ password }` (8..128 caracteres),
  actualiza `passwordHash` y revoca los refresh tokens vigentes del usuario
  dentro de una transacción. Responde `200` con el usuario seguro (sin hash).
  Un objetivo de igual/mayor rango responde `403`; uno de otra organización
  `404`.

## 5. Recibos, recurrencias y suscripciones

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| GET | `/donations/:id/receipt` | dueño del socio o ADMIN/SUPERADMIN de la org | PDF de recibo |
| GET | `/receipts/:captureId` | dueño del socio o ADMIN/SUPERADMIN de la org | PDF de recibo por captura |
| PATCH | `/donations/recurring/:id` | dueño del socio o ADMIN/SUPERADMIN de la org | Cambia `recurringStatus` |
| GET | `/subscriptions` | SUPERADMIN, ADMIN | Listado consolidado de suscripciones de la org |

- Un ADMIN/SUPERADMIN ya no necesita fila `Member` para descargar recibos ni
  cambiar recurrencias: se autoriza por rol dentro de su organización. Un
  usuario no administrador sigue resolviendo su `Member` por email/RUT y solo
  ve/modifica lo propio; un recibo o recurrencia ajena responde `404`.
- El PDF admite donaciones sin `Member` mostrando `Donante anónimo`.
- `PATCH /donations/recurring/:id` acepta `{ status: ACTIVE | PAUSED | CANCELLED }`
  y, si la donación tiene `subscriptionId`, actualiza en una sola transacción
  la `RecurringSubscription` asociada y **todas** las donaciones de esa
  suscripción (`updateMany` por `subscriptionId` + `organizationId`).
- `GET /subscriptions` devuelve cada suscripción con `member`
  (`id, firstName, lastName, email, name`), `campaign` (`id, name, status` o
  `null`), `amount` numérico, `donationsCount`, `succeededCount`,
  `totalSucceeded` y `lastDonationAt`.

## 6. Campañas

- `PATCH /campaigns/:id` acepta además `endDate` (ISO 8601) en
  `UpdateCampaignDto` y lo persiste en la campaña.
- `PATCH /campaigns/:id` con `{ status: "COMPLETED" }` cierra la campaña y sus
  páginas P2P hijas, y devuelve un objeto `Campaign` normalizado (antes devolvía
  el arreglo de la transacción).

## 7. Autoservicio de suscripciones en `/portal`

Sin cobro real: no se llama a ninguna pasarela ni se crea una donación pagada.
Crear una suscripción sólo registra la `RecurringSubscription` con estado
`ACTIVE`, `captureId: null` y `nextChargeAt` futuro.

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| GET | `/portal/donations` | autenticado | Alias de `GET /donations/me` |
| GET | `/portal/donations/:id/receipt` | dueño o ADMIN/SUPERADMIN de la org | PDF de recibo propio |
| GET | `/portal/subscriptions` | autenticado | Suscripciones propias |
| POST | `/portal/subscriptions` | autenticado con ficha `Member` | Crea suscripción propia sin cobro |
| PATCH | `/portal/subscriptions/:id` | dueño o ADMIN/SUPERADMIN de la org | Pausa/cancela/reactiva, frecuencia o monto |
| GET | `/subscriptions/me` | autenticado | Alias de `GET /portal/subscriptions` |
| POST | `/subscriptions` | autenticado con ficha `Member` | Alias de `POST /portal/subscriptions` |
| PATCH | `/subscriptions/:id` | dueño o ADMIN/SUPERADMIN de la org | Alias de `PATCH /portal/subscriptions/:id` |

DTO de creación: `{ frequency: "MONTHLY" | "QUARTERLY" | "ANNUAL", amount >= 1, campaignId? }`.
DTO de actualización: `{ status?: "ACTIVE" | "PAUSED" | "CANCELLED", frequency?: ..., amount? }`.

Errores claros:

- Sin ficha `Member` asociada al usuario: `404`
  `No hay ficha de socio asociada a tu usuario en esta organización`.
- Campaña de otra organización: `404` `Campaña no encontrada en esta organización`.
- Suscripción ajena: `404` `Suscripción no encontrada`.
- Frecuencia/estado/monto inválido o campo extra: `400`.
- Al cambiar `status` de una suscripción se actualizan la suscripción y todas
  sus donaciones asociadas en una única transacción (primero la fila de la
  suscripción, luego `updateMany` de donaciones), igual que
  `PATCH /donations/recurring/:id`, para que PATCH concurrentes dejen ambos
  lados en el mismo estado.

## 8. Pruebas P1 (también cubren PIN-88)

- E2E nuevo: `backend/test/pin-122-internal.e2e-spec.ts` cubre:
  - ownership de recibos: un socio no ve recibos de otro (`404`), el dueño sí,
    ADMIN sin `Member` sí, otra organización `404`;
  - aislamiento P2P entre tenants en `/campaigns/:id/p2p`, `/p2p-pages` y
    `/campaigns/:id/p2p/:pageId`;
  - reentrancia/idempotencia de callbacks: dos callbacks concurrentes con el
    mismo `eventId` producen un `201` y un `409`, el monto se incrementa una
    sola vez y un evento nuevo sobre una donación final no duplica el monto;
  - sincronización de todas las donaciones de una suscripción (al menos 2
    donaciones) al cambiar una recurrencia y consistencia bajo PATCH
    concurrentes `PAUSED`/`CANCELLED` en `/donations/recurring/:id` y
    `/portal/subscriptions/:id`;
  - publicaciones, donantes, usuarios/password/reset, campañas, suscripciones
    admin y autoservicio `/portal`.
- Unitarias nuevas/ampliadas en `publications`, `subscriptions`, `users`,
  `members`, `campaigns` y `donations`.
- El webhook añade un reintento acotado ante conflicto de serialización
  (`P2034`) además del `409` por replay (`P2002`/evento previo), para que la
  concurrencia real no expire en `500`.

## Migración y despliegue

- Migración nueva: `backend/prisma/migrations/20261222180000_add_publications`.
  Es aditiva (sólo crea `Publication` y sus índices/FKs).
- **No aplicar en producción desde este PR.** Cuando se apruebe, ejecutar el
  paso de migración acordado (`./deploy.sh migrate` o `npx prisma migrate deploy`)
  y desplegar el backend después.
- Local/CI: validada con `prisma migrate deploy` sobre PostgreSQL 16 efímero.
