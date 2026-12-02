-- CreateEnum
CREATE TYPE "message_sender_type" AS ENUM ('customer', 'agent');

-- AlterTable: added empty, filled in, then required (existing rows would
-- fail a NOT NULL column without a default).
ALTER TABLE "message" ADD COLUMN "senderType" "message_sender_type";

-- So far the student writes every inbound message and an agent every
-- outbound one.
UPDATE "message"
SET "senderType" = CASE "direction"
  WHEN 'inbound' THEN 'customer'::"message_sender_type"
  ELSE 'agent'::"message_sender_type"
END;

ALTER TABLE "message" ALTER COLUMN "senderType" SET NOT NULL;
