-- Migración estrictamente aditiva:
-- 1) DemoRequest.organizationId NULLABLE + índice + FK (sin NOT NULL, sin backfill
--    ni cambios destructivos; se puede aplicar antes de desplegar el código).
-- 2) Tabla nueva DonationWebhookEvent para anti-replay de webhooks firmados.
ALTER TABLE "DemoRequest" ADD COLUMN "organizationId" TEXT;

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
