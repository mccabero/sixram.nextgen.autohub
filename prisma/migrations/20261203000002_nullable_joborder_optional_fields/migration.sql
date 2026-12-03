-- AlterTable: make EstimateId, ServiceGroupId, AdvisorUserId, EstimatorUserId, ApproverUserId nullable
-- These are not required for kiosk walk-in job orders (no estimate, no assigned staff)

ALTER TABLE "JobOrders" ALTER COLUMN "EstimateId"      DROP NOT NULL;
ALTER TABLE "JobOrders" ALTER COLUMN "ServiceGroupId"  DROP NOT NULL;
ALTER TABLE "JobOrders" ALTER COLUMN "AdvisorUserId"   DROP NOT NULL;
ALTER TABLE "JobOrders" ALTER COLUMN "EstimatorUserId" DROP NOT NULL;
ALTER TABLE "JobOrders" ALTER COLUMN "ApproverUserId"  DROP NOT NULL;
