# Seguridad crítica 2: webhook de donaciones, demos, especies y P2P

Fecha: 2026-12-22. Rama: `forja/impacta-aislamiento-org-2` (integrada sobre `dedec32`, PR #18).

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

### Origen del secreto y ubicación en Fenix (solo lectura, sin valores)

- Origen: el código actual solo genera referencias mock (`mock_ref_*`) y no integra un proveedor real ni SDK de pagos; `docs/P2P_ESTADO_BACKEND.md` deja Webpay/Flow como pendiente. Por tanto no existe un panel de proveedor del que leerlo todavía: para el contrato actual es un secreto compartido generado aparte por el operador (aleatorio) y configurado tanto en el backend como en el gateway/mock. Si más adelante se integra Webpay/Flow, el secreto/certificado se obtendrá del panel/credenciales que entregue el proveedor y se guardará solo en el servidor.
- Archivo de entorno en Fenix: el `.env` privado de la raíz del repositorio, cargado por `docker-compose.yml` (`env_file: - .env`) y por `deploy.sh` (`$REPO_ROOT/.env`). Según `PLAN.md`, en Fenix el checkout vive en `/home/jnovoas/proyectos/ONG_Impacta/`, por lo que el archivo es `/home/jnovoas/proyectos/ONG_Impacta/.env`. Agregar allí `DONATIONS_WEBHOOK_SECRET=...` (sin versionarlo ni copiarlo al frontend).

## 2. `GET /api/demo-requests` por organización

- `DemoRequest.organizationId` es **nullable** en Prisma; tiene índice `(organizationId, createdAt)` y FK a `Organization`. La migración es **estrictamente aditiva** (columna nullable + índice + FK + backfill seguro; sin `NOT NULL`, sin `DROP` ni cambios destructivos), por lo que puede aplicarse antes de desplegar el código nuevo (el código viejo sigue insertando sin `organizationId`).
- Migración nueva: `backend/prisma/migrations/20261222160000_demo_requests_tenant_webhook_events`.
  - **Filas existentes:** el mismo SQL las asigna a la organización con slug `impacta` o, si no existe, a la organización más antigua. Si no existe ninguna organización, no aborta: las filas quedan con `organizationId = NULL` y las consultas filtradas por organización no las muestran. Las solicitudes nuevas siempre guardan la organización resuelta en el servidor (nunca desde el cuerpo). Para revisar o reasignar filas que hayan quedado `NULL` (por ejemplo, tras aplicar la migración antes de que existiera una organización), ejecutar por separado y bajo revisión:
    ```sql
    -- Revisar filas legadas sin organización:
    SELECT "id", "email", "createdAt" FROM "DemoRequest" WHERE "organizationId" IS NULL;

    -- Asignarlas a una organización concreta (slug 'impacta'):
    UPDATE "DemoRequest"
    SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "slug" = 'impacta')
    WHERE "organizationId" IS NULL;

    -- O si solo hay una organización en la base:
    UPDATE "DemoRequest"
    SET "organizationId" = (SELECT "id" FROM "Organization")
    WHERE "organizationId" IS NULL
      AND (SELECT COUNT(*) FROM "Organization") = 1;
    ```
- **Paso de migración:** en Fenix, `./deploy.sh migrate` (ejecuta `docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm --no-deps backend npx prisma migrate deploy`); equivalente local/CI: `cd backend && npx prisma migrate deploy`. La migración exacta es `20261222160000_demo_requests_tenant_webhook_events`. **No fue aplicada** en dev/producción; solo se validó en un PostgreSQL efímero de pruebas.
- `POST /api/demo-requests` (público) asigna la organización resuelta por `DEMO_REQUESTS_ORGANIZATION_SLUG` (por defecto `impacta`, con fallback a la organización más antigua si la variable no está definida). El DTO no acepta `organizationId`; un campo extra se rechaza con `400`.
- `GET /api/demo-requests` filtra con `organizationId` tomado del JWT (`@CurrentTenant`).

## 3. `PATCH /api/species/:id`

- DTO `UpdateSpeciesDto` con whitelist (sin `organizationId`).
- La actualización usa `where: { id, organizationId: orgId }` además de la verificación previa `findOne(orgId, id)` y campos explícitos. Un `organizationId` en el cuerpo se rechaza con `400` y un ID de otra organización responde `404`.

## 4. P2P: pertenencia y respuesta pública mínima

- `POST /api/campaigns/:id/p2p` verifica que la campaña y el socio (`memberId`) existan en la organización del JWT (el socio además debe estar `ACTIVE`). Si no, `404`.
- `PATCH /api/campaigns/:id/p2p/:pageId` actualiza con `where` incluyendo `id`, `campaignId` y `organizationId`.
- `GET /api/p2p/:slug` (público) devuelve solo `{ title, currentAmount, personalGoal, percentRaised, daysLeft, organization: { name, logo }, campaign: { name, description, endDate }, donations: [{ amount, createdAt }] }`: sin IDs internos, sin email y sin datos de socios ni de donantes.
- Se tipó el DTO de `updateCampaign` (se eliminó el último `dto: any` del backend) y el `ValidationPipe` global mantiene `whitelist` + `forbidNonWhitelisted`.

## Pendientes

- Integrar el gateway real (Webpay/Flow u otro) con este contrato HMAC; hoy el repositorio solo genera `mock_ref_*`.
- Aplicar la migración mediante `./deploy.sh migrate` o `npx prisma migrate deploy` en el momento acordado (no ejecutada aquí); asignar filas legadas con el SQL documentado si corresponde.
- Ajustar la UI pública P2P si consume nombres de socio/donante retirados de la respuesta pública.
- Re-ejecutar ataques de Argos y revisar PR antes de fusionar.
