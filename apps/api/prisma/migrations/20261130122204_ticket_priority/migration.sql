-- CreateEnum
CREATE TYPE "ticket_priority" AS ENUM ('low', 'normal', 'high', 'urgent');

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "priority" "ticket_priority" NOT NULL DEFAULT 'normal';

-- CreateIndex
CREATE INDEX "ticket_priority_idx" ON "ticket"("priority");
