-- Subjects are capped at 200 characters (TICKET_SUBJECT_MAX); cut longer
-- ones to fit, ending in "…". The emails keep their full subject.
UPDATE "ticket"
SET "subject" = rtrim(left("subject", 199)) || '…'
WHERE char_length("subject") > 200;

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ALTER COLUMN "subject" SET DATA TYPE VARCHAR(200);

-- Existing tickets take their first email's text as the description (at most
-- TICKET_DESCRIPTION_MAX = 20000 characters), like new tickets from email.
UPDATE "ticket" t
SET "description" = CASE
  WHEN char_length(first_message.body) > 20000
    THEN rtrim(left(first_message.body, 19999)) || '…'
  ELSE first_message.body
END
FROM (
  SELECT DISTINCT ON ("ticketId") "ticketId", btrim(coalesce("textBody", '')) AS body
  FROM "message"
  ORDER BY "ticketId", "createdAt", "id"
) first_message
WHERE first_message."ticketId" = t."id";
