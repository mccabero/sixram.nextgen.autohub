-- DropForeignKey
ALTER TABLE "Vehicles" DROP CONSTRAINT "FK_Vehicle_Transmission_Parameter";

-- AlterTable
ALTER TABLE "Vehicles" DROP COLUMN "TransmissionParameterId";
