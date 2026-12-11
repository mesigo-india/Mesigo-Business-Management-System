-- CreateEnum
CREATE TYPE "PostingIntentKind" AS ENUM ('SALE_INVOICE', 'PURCHASE_BILL', 'PAYMENT', 'LOGISTICS_COST', 'GST', 'TDS', 'FX', 'VALUATION', 'PROFIT', 'OPENING', 'FY', 'HSN');

-- CreateTable
CREATE TABLE "PostingIntent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" "PostingIntentKind" NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DISABLED',
    "journalId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostingIntent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PostingIntent_idempotencyKey_key" ON "PostingIntent"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "PostingIntent" ADD CONSTRAINT "PostingIntent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
