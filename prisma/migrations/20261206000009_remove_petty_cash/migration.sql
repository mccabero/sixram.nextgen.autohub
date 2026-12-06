-- DropForeignKey
ALTER TABLE "PettyCash" DROP CONSTRAINT IF EXISTS "FK_PettyCash_JobStatus";

-- DropForeignKey
ALTER TABLE "PettyCash" DROP CONSTRAINT IF EXISTS "FK_PettyCash_PaidBy_User";

-- DropTable
DROP TABLE IF EXISTS "PettyCash";
