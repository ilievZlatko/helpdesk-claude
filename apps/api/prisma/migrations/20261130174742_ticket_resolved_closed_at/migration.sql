-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "resolvedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "ticket_resolvedAt_idx" ON "ticket"("resolvedAt");
