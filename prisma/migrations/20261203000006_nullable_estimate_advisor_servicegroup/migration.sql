-- AlterTable: make AdvisorUserId and ServiceGroupId nullable on Estimates
-- Kiosk walk-ins create an availment before an advisor is assigned;
-- staff fills these in when converting the availment to a job order.

ALTER TABLE "Estimates" ALTER COLUMN "AdvisorUserId" DROP NOT NULL,
ALTER COLUMN "ServiceGroupId" DROP NOT NULL;
