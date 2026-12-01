-- The ticket description duplicated the first email, which already
-- describes the problem: drop it. Subjects keep their 200-character cap.

-- AlterTable
ALTER TABLE "ticket" DROP COLUMN "description";
