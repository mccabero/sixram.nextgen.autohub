-- Drop JobOrderProducts table (products are managed via EstimateProducts only)
DROP TABLE IF EXISTS "JobOrderProducts";

-- Replace ExpirationDate (DateTime) with AvailmentTime (VARCHAR 10) in JobOrders
ALTER TABLE "JobOrders" DROP COLUMN IF EXISTS "ExpirationDate";
ALTER TABLE "JobOrders" ADD COLUMN IF NOT EXISTS "AvailmentTime" VARCHAR(10);
