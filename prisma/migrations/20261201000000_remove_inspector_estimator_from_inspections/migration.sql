-- DropForeignKey
ALTER TABLE "Inspections" DROP CONSTRAINT "FK_Inspection_EstimatorUser";

-- DropForeignKey
ALTER TABLE "Inspections" DROP CONSTRAINT "FK_Inspection_InspectorUser";

-- AlterTable
ALTER TABLE "Inspections" DROP COLUMN "EstimatorUserId",
DROP COLUMN "InspectorUserId";
