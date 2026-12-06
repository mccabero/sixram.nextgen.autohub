-- AlterTable
ALTER TABLE "Estimates" DROP COLUMN "ExpirationDate";
ALTER TABLE "Estimates" ADD COLUMN "AvailmentTime" VARCHAR(10) NULL;
