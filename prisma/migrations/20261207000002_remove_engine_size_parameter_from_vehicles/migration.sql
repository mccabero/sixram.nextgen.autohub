-- Drop FK constraint and EngineSizeParameterId column from Vehicles
ALTER TABLE "Vehicles" DROP CONSTRAINT IF EXISTS "FK_Vehicle_EngineSize_Parameter";
ALTER TABLE "Vehicles" DROP COLUMN IF EXISTS "EngineSizeParameterId";
