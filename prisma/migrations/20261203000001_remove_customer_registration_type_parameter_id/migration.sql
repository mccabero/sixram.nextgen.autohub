-- DropForeignKey
ALTER TABLE "Vehicles" DROP CONSTRAINT "FK_Vehicle_CustomerRegistrationType_Parameter";

-- AlterTable
ALTER TABLE "Vehicles" DROP COLUMN "CustomerRegistrationTypeParameterId";
