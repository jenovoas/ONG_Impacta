# Seguridad crítica 2: webhook de donaciones, demos, especies y P2P

Fecha: 2026-12-22. Rama: `forja/impacta-aislamiento-org-2` (parte de `1b59652`, PR #18).

## 1. Webhook `POST /api/donations/callback`

No existía un gateway real en el repositorio (solo `mock_ref_*`), por lo que se documenta el contrato HMAC explícito que debe implementar el gateway/mock antes de habilitar cobros reales:

- Variable de entorno: **`DONATIONS_WEBHOOK_SECRET`**. Si falta o está vacía, el callback responde `503 WEBHOOK_NOT_CONFIGURED` y nunca acepta el evento.
- Cabeceras obligatorias:
  - `x-webhook-signature`: HMAC-SHA256 en hexadecimal de `"{timestamp}.{eventId}.{rawBody}"` (se acepta prefijo `sha256=`). Se compara en tiempo constante con `crypto.timingSafeEqual`.
  - `x-webhook-timestamp`: Unix timestamp en segundos; ventana máxima ±300 s.
  - `x-webhook-event-id`: identificador único del evento (1–200 caracteres ASCII imprimibles).
- Cuerpo JSON validado por DTO: `{ gatewayRef, status: 'SUCCEEDED' | 'FAILED', organizationId }`. La firma cubre el cuerpo crudo (`req.rawBody`); `main.ts` habilita `rawBody: true`. No se aceptan campos extra (`whitelist` + `forbidNonWhitelisted`).
- Aislamiento: la donación se busca por `gatewayRef` **y** `organizationId`; una referencia de otra organización responde `404` y no se modifica.
- Anti-replay: el `eventId` se registra en `DonationWebhookEvent` con índice único `(organizationId, eventId)`. Un evento ya visto responde `409` (y una carrera concurrente también se traduce a `409` por `P2002`).
- Idempotencia: solo se permite la transición `PENDING -> SUCCEEDED | FAILED` con `updateMany` condicional sobre `status = 'PENDING'`. Un estado final (`SUCCEEDED` o `FAILED`) nunca se reescribe ni revierte; un evento nuevo sobre una donación ya final devuelve el estado existente sin duplicar incrementos.

## 2. `GET /api/demo-requests` por organización

- `DemoRequest.organizationId` es obligatorio en Prisma y tiene FK/índice por organización.
- Migración nueva: `backend/prisma/migrations/20261222160000_demo_requests_tenant_webhook_events`.
  - **Filas existentes:** se asignan a la organización con slug `impacta`; si no existe, a la organización más antigua. Si hay filas y ningún `Organization`, la migración se detiene con error para no dejar datos huérfanos.
  - La migración **no fue aplicada** en dev/producción; solo se validó en un PostgreSQL efímero de pruebas.
- `POST /api/demo-requests` (público) asigna la organización resuelta por `DEMO_REQUESTS_ORGANIZATION_SLUG` (por defecto `impacta`, con fallback a la organización más antigua si la variable no está definida). El DTO no acepta `organizationId`; un campo extra se rechaza con `400`.
- `GET /api/demo-requests` filtra con `organizationId` tomado del JWT (`@CurrentTenant`).

## 3. `PATCH /api/species/:id`

- DTO `UpdateSpeciesDto` con whitelist (sin `organizationId`).
- La actualización usa `where: { id, organizationId: orgId }` además de la verificación previa `findOne(orgId, id)`. Un `organizationId` en el cuerpo se rechaza con `400` y un ID de otra organización responde `404`.

## 4. P2P: pertenencia y respuesta pública mínima

- `POST /api/campaigns/:id/p2p` verifica que la campaña y el socio (`memberId`) existan en la organización del JWT (el socio además debe estar `ACTIVE`). Si no, `404`.
- `PATCH /api/campaigns/:id/p2p/:pageId` actualiza con `where` incluyendo `id`, `campaignId` y `organizationId`.
- `GET /api/p2p/:slug` (público) devuelve solo `{ title, currentAmount, personalGoal, percentRaised, daysLeft, organization: { name, logo }, campaign: { name, description, endDate }, donations: [{ amount, createdAt }] }`: sin IDs internos, sin email y sin datos de socios ni de donantes.
- Se tipó el DTO de `updateCampaign` (se eliminó el último `dto: any` del backend) y el `ValidationPipe` global mantiene `whitelist` + `forbidNonWhitelisted`.

## Pendientes

- Integrar el gateway real (Webpay/Flow u otro) con este contrato HMAC; hoy el repositorio solo genera `mock_ref_*`.
- Aplicar la migración mediante el proceso operativo acordado (no ejecutada aquí).
- Ajustar la UI pública P2P si consume nombres de socio/donante retirados de la respuesta pública.
- Re-ejecutar ataques de Argos y revisar PR antes de fusionar.
