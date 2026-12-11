-- CreateEnum
CREATE TYPE "GstChoice" AS ENUM ('LUT_WITHOUT_IGST', 'IGST_PAYABLE');

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "exporterPartyId" TEXT,
ADD COLUMN     "gstChoice" "GstChoice",
ADD COLUMN     "incotermCode" TEXT;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_exporterPartyId_fkey" FOREIGN KEY ("exporterPartyId") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;
