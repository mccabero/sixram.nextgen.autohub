-- Drop FK constraint and EngineTypeParameterId column from Vehicles
ALTER TABLE "Vehicles" DROP CONSTRAINT IF EXISTS "FK_Vehicle_EngineType_Parameter";
ALTER TABLE "Vehicles" DROP COLUMN IF EXISTS "EngineTypeParameterId";
