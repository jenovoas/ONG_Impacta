-- Migración estrictamente aditiva:
-- 1) DemoRequest.organizationId NULLABLE + índice + FK, con backfill seguro de
--    filas existentes a la organización slug 'impacta' o, si no existe, a la
--    organización más antigua. Si no hay ninguna organización, las filas quedan
--    NULL (no se aborta). Sin NOT NULL ni cambios destructivos: se puede
--    aplicar antes de desplegar el código nuevo.
-- 2) Tabla nueva DonationWebhookEvent para anti-replay de webhooks firmados.
ALTER TABLE "DemoRequest" ADD COLUMN "organizationId" TEXT;

UPDATE "DemoRequest" AS d
SET "organizationId" = COALESCE(
    (
        SELECT o."id"
        FROM "Organization" AS o
        WHERE o."slug" = 'impacta'
        ORDER BY o."createdAt" ASC, o."id" ASC
        LIMIT 1
    ),
    (
        SELECT o."id"
        FROM "Organization" AS o
        ORDER BY o."createdAt" ASC, o."id" ASC
        LIMIT 1
    )
)
WHERE d."organizationId" IS NULL;

CREATE INDEX "DemoRequest_organizationId_createdAt_idx" ON "DemoRequest"("organizationId", "createdAt");

ALTER TABLE "DemoRequest"
ADD CONSTRAINT "DemoRequest_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "DonationWebhookEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "donationId" TEXT,
    "gatewayRef" TEXT,
    "status" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DonationWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DonationWebhookEvent_organizationId_eventId_key" ON "DonationWebhookEvent"("organizationId", "eventId");

CREATE INDEX "DonationWebhookEvent_organizationId_receivedAt_idx" ON "DonationWebhookEvent"("organizationId", "receivedAt");

ALTER TABLE "DonationWebhookEvent"
ADD CONSTRAINT "DonationWebhookEvent_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
