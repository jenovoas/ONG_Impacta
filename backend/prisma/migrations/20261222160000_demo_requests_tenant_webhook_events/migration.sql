-- DemoRequest: add mandatory tenant ownership and backfill legacy rows.
-- Existing rows are assigned to the default organization (slug 'impacta'),
-- or to the oldest organization if 'impacta' does not exist. If legacy rows
-- exist and there is no Organization at all, the migration aborts instead of
-- silently leaving rows without a tenant.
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

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "DemoRequest" WHERE "organizationId" IS NULL) THEN
        RAISE EXCEPTION 'Cannot backfill DemoRequest.organizationId: no Organization exists';
    END IF;
END $$;

ALTER TABLE "DemoRequest" ALTER COLUMN "organizationId" SET NOT NULL;

CREATE INDEX "DemoRequest_organizationId_createdAt_idx" ON "DemoRequest"("organizationId", "createdAt");

ALTER TABLE "DemoRequest"
ADD CONSTRAINT "DemoRequest_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- Anti-replay store for signed donation webhooks (scoped by organization).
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
