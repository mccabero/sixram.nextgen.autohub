-- AlterTable: drop EstimatorUserId and ApproverUserId from Estimates
-- These fields are no longer needed; advisor is sufficient for the workflow

ALTER TABLE "Estimates" DROP CONSTRAINT "FK_Estimate_EstimatorUser";
ALTER TABLE "Estimates" DROP CONSTRAINT "FK_Estimate_Approver";
ALTER TABLE "Estimates" DROP COLUMN "EstimatorUserId";
ALTER TABLE "Estimates" DROP COLUMN "ApproverUserId";
