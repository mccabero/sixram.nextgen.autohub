-- Drop FK constraint and OdometerParameterId column from Vehicles
ALTER TABLE "Vehicles" DROP CONSTRAINT IF EXISTS "FK_Vehicle_Odometer_Parameter";
ALTER TABLE "Vehicles" DROP COLUMN IF EXISTS "OdometerParameterId";
