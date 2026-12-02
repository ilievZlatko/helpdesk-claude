-- CreateEnum
CREATE TYPE "message_delivery_status" AS ENUM ('pending', 'sent', 'failed');

-- AlterTable
ALTER TABLE "message" ADD COLUMN     "deliveryStatus" "message_delivery_status";


-- Replies already stored (the seed's) were sent.
UPDATE "message" SET "deliveryStatus" = 'sent' WHERE "direction" = 'outbound';
