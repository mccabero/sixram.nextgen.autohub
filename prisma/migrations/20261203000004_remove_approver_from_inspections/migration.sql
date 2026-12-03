-- AlterTable: drop ApproverUserId from Inspections
-- Approver role is no longer part of the inspection workflow

ALTER TABLE "Inspections" DROP COLUMN "ApproverUserId";
