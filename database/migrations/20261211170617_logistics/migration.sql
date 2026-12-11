-- CreateEnum
CREATE TYPE "LogisticsCostKind" AS ENUM ('FREIGHT', 'INLAND', 'PORT', 'INSURANCE', 'OTHER');

-- CreateTable
CREATE TABLE "LogisticsJob" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "forwarderPartyId" TEXT,
    "chaPartyId" TEXT,
    "shippingLinePartyId" TEXT,
    "containerNumber" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogisticsJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogisticsCost" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "kind" "LogisticsCostKind" NOT NULL,
    "otherName" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "currencyCode" TEXT NOT NULL,

    CONSTRAINT "LogisticsCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackingNote" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "happenedOn" DATE NOT NULL,

    CONSTRAINT "TrackingNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogisticsPost" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DISABLED',
    "journalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogisticsPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LogisticsJob_shipmentId_key" ON "LogisticsJob"("shipmentId");

-- CreateIndex
CREATE UNIQUE INDEX "LogisticsPost_jobId_key" ON "LogisticsPost"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "LogisticsPost_idempotencyKey_key" ON "LogisticsPost"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "LogisticsJob" ADD CONSTRAINT "LogisticsJob_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsJob" ADD CONSTRAINT "LogisticsJob_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsJob" ADD CONSTRAINT "LogisticsJob_forwarderPartyId_fkey" FOREIGN KEY ("forwarderPartyId") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsJob" ADD CONSTRAINT "LogisticsJob_chaPartyId_fkey" FOREIGN KEY ("chaPartyId") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsJob" ADD CONSTRAINT "LogisticsJob_shippingLinePartyId_fkey" FOREIGN KEY ("shippingLinePartyId") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsCost" ADD CONSTRAINT "LogisticsCost_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "LogisticsJob"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackingNote" ADD CONSTRAINT "TrackingNote_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "LogisticsJob"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsPost" ADD CONSTRAINT "LogisticsPost_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "LogisticsJob"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
