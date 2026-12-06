-- DropForeignKey
ALTER TABLE "QuickSalesProducts" DROP CONSTRAINT IF EXISTS "FK_QuickSalesProduct_Product";

-- DropForeignKey
ALTER TABLE "QuickSalesProducts" DROP CONSTRAINT IF EXISTS "FK_QuickSalesProduct_QuickSales";

-- DropForeignKey
ALTER TABLE "QuickSales" DROP CONSTRAINT IF EXISTS "FK_QuickSales_Customer";

-- DropForeignKey
ALTER TABLE "QuickSales" DROP CONSTRAINT IF EXISTS "FK_QuickSales_JobStatus";

-- DropForeignKey
ALTER TABLE "QuickSales" DROP CONSTRAINT IF EXISTS "FK_QuickSales_PaymentTypeParameter";

-- DropForeignKey
ALTER TABLE "QuickSales" DROP CONSTRAINT IF EXISTS "FK_QuickSales_SalesPersonUser";

-- DropTable
DROP TABLE IF EXISTS "QuickSalesProducts";

-- DropTable
DROP TABLE IF EXISTS "QuickSales";

-- AlterTable
ALTER TABLE "Products" DROP COLUMN IF EXISTS "IsQuickSalesProduct";
