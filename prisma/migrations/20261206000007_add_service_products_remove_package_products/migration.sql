-- DropForeignKey
ALTER TABLE "PackageProducts" DROP CONSTRAINT IF EXISTS "FK_PackageProduct_Package";

-- DropForeignKey
ALTER TABLE "PackageProducts" DROP CONSTRAINT IF EXISTS "FK_PackageProduct_Product";

-- DropTable
DROP TABLE IF EXISTS "PackageProducts";

-- CreateTable
CREATE TABLE "ServiceProducts" (
    "Id" SERIAL NOT NULL,
    "ServiceId" INTEGER NOT NULL,
    "ProductId" INTEGER NOT NULL,
    "Price" DECIMAL(18,2) NOT NULL,
    "Qty" INTEGER NOT NULL,
    "Amount" DECIMAL(18,2) NOT NULL,
    "CreatedById" INTEGER NOT NULL,
    "CreatedDateTime" TIMESTAMP(3) NOT NULL,
    "UpdatedById" INTEGER NOT NULL,
    "UpdatedDateTime" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceProducts_pkey" PRIMARY KEY ("Id")
);

-- AddForeignKey
ALTER TABLE "ServiceProducts" ADD CONSTRAINT "FK_ServiceProduct_Service" FOREIGN KEY ("ServiceId") REFERENCES "Services"("Id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ServiceProducts" ADD CONSTRAINT "FK_ServiceProduct_Product" FOREIGN KEY ("ProductId") REFERENCES "Products"("Id") ON DELETE NO ACTION ON UPDATE NO ACTION;
