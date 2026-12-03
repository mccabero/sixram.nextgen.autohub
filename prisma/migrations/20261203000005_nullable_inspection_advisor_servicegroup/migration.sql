-- AlterTable: make AdvisorUserId and ServiceGroupId nullable on Inspections
-- Kiosk walk-ins arrive without an assigned advisor or service group;
-- these are filled in by staff when converting the inspection to a job order.

ALTER TABLE "Inspections" ALTER COLUMN "AdvisorUserId" DROP NOT NULL,
ALTER COLUMN "ServiceGroupId" DROP NOT NULL;
