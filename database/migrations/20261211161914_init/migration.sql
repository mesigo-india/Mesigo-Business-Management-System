-- CreateEnum
CREATE TYPE "RegistrationKind" AS ENUM ('PAN', 'GSTIN', 'IEC', 'AD_CODE', 'LUT', 'INCORPORATION');

-- CreateEnum
CREATE TYPE "AccountGroup" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "JournalStatus" AS ENUM ('DRAFT', 'POSTED');

-- CreateEnum
CREATE TYPE "JournalKind" AS ENUM ('MANUAL', 'SALE', 'PURCHASE', 'PAYMENT', 'LOGISTICS', 'TAX', 'FX_DIFFERENCE', 'VALUATION', 'PROFIT', 'OPENING', 'HSN');

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "addressLine" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Registration" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" "RegistrationKind" NOT NULL,
    "valueEnc" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Registration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'gu',
    "theme" TEXT NOT NULL DEFAULT 'light',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameGu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRole" (
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("userId","roleId")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Currency" (
    "code" TEXT NOT NULL,
    "nameGu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "minorUnits" INTEGER NOT NULL DEFAULT 2,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Currency_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "NumberSequence" (
    "id" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "nextNumber" INTEGER NOT NULL,
    "padding" INTEGER NOT NULL DEFAULT 4,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NumberSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "group" "AccountGroup" NOT NULL,
    "nameGu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "code" TEXT,
    "reportTag" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiscalPeriod" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "startsOn" TIMESTAMP(3),
    "endsOn" TIMESTAMP(3),
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "fyApproved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "FiscalPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Journal" (
    "id" TEXT NOT NULL,
    "number" TEXT,
    "kind" "JournalKind" NOT NULL,
    "status" "JournalStatus" NOT NULL DEFAULT 'DRAFT',
    "periodId" TEXT NOT NULL,
    "memo" TEXT NOT NULL,
    "taxChoice" TEXT,
    "postedAt" TIMESTAMP(3),
    "reversalOfId" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Journal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "journalId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "debit" DECIMAL(18,2) NOT NULL,
    "credit" DECIMAL(18,2) NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "fxCaptureId" TEXT,

    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FxCapture" (
    "id" TEXT NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "rate" DECIMAL(18,8) NOT NULL,
    "sourceName" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "enteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enteredById" TEXT NOT NULL,

    CONSTRAINT "FxCapture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankLine" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "bookedOn" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "journalLineId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostingPolicy" (
    "key" TEXT NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "noteGu" TEXT NOT NULL,
    "noteEn" TEXT NOT NULL,

    CONSTRAINT "PostingPolicy_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Registration_companyId_kind_key" ON "Registration"("companyId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Role_code_key" ON "Role"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_code_key" ON "Permission"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "NumberSequence_documentType_key" ON "NumberSequence"("documentType");

-- CreateIndex
CREATE UNIQUE INDEX "Account_companyId_reportTag_key" ON "Account"("companyId", "reportTag");

-- CreateIndex
CREATE UNIQUE INDEX "FiscalPeriod_companyId_label_key" ON "FiscalPeriod"("companyId", "label");

-- CreateIndex
CREATE UNIQUE INDEX "Journal_number_key" ON "Journal"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Journal_reversalOfId_key" ON "Journal"("reversalOfId");

-- CreateIndex
CREATE UNIQUE INDEX "Journal_idempotencyKey_key" ON "Journal"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Journal_status_idx" ON "Journal"("status");

-- CreateIndex
CREATE INDEX "JournalLine_journalId_idx" ON "JournalLine"("journalId");

-- CreateIndex
CREATE INDEX "JournalLine_accountId_idx" ON "JournalLine"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "BankLine_journalLineId_key" ON "BankLine"("journalLineId");

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalPeriod" ADD CONSTRAINT "FiscalPeriod_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "FiscalPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "Journal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_journalId_fkey" FOREIGN KEY ("journalId") REFERENCES "Journal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_fxCaptureId_fkey" FOREIGN KEY ("fxCaptureId") REFERENCES "FxCapture"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FxCapture" ADD CONSTRAINT "FxCapture_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankLine" ADD CONSTRAINT "BankLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankLine" ADD CONSTRAINT "BankLine_journalLineId_fkey" FOREIGN KEY ("journalLineId") REFERENCES "JournalLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Unapproved policies stay off until a later migration removes these guards.
ALTER TABLE "JournalLine" ADD CONSTRAINT "journal_line_one_side" CHECK (("debit" > 0 AND "credit" = 0) OR ("credit" > 0 AND "debit" = 0));

ALTER TABLE "Journal" ADD CONSTRAINT "journal_tax_choice_values" CHECK ("taxChoice" IS NULL OR "taxChoice" IN ('LUT_WITHOUT_IGST', 'IGST_PAYABLE', 'TDS'));

ALTER TABLE "Journal" ADD CONSTRAINT "journal_tax_choice_only_on_tax" CHECK (("kind"::text = 'TAX' AND "taxChoice" IS NOT NULL) OR ("kind"::text <> 'TAX' AND "taxChoice" IS NULL));

ALTER TABLE "FiscalPeriod" ADD CONSTRAINT "period_not_a_financial_year" CHECK ("fyApproved" = false AND "startsOn" IS NULL AND "endsOn" IS NULL);

CREATE UNIQUE INDEX "FiscalPeriod_one_per_company" ON "FiscalPeriod"("companyId");

CREATE OR REPLACE FUNCTION mesigo_reject_posted_journal_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status::text = 'POSTED' THEN
      RAISE EXCEPTION 'posted journal cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status::text = 'POSTED' THEN
    RAISE EXCEPTION 'posted journal cannot be updated';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER journal_immutable
BEFORE UPDATE OR DELETE ON "Journal"
FOR EACH ROW EXECUTE FUNCTION mesigo_reject_posted_journal_change();

CREATE OR REPLACE FUNCTION mesigo_reject_posted_line_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_status text;
  parent_id text;
BEGIN
  parent_id := COALESCE(NEW."journalId", OLD."journalId");
  SELECT status::text INTO parent_status FROM "Journal" WHERE id = parent_id;
  IF parent_status = 'POSTED' THEN
    RAISE EXCEPTION 'lines of a posted journal cannot change';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER journal_line_immutable
BEFORE INSERT OR UPDATE OR DELETE ON "JournalLine"
FOR EACH ROW EXECUTE FUNCTION mesigo_reject_posted_line_change();

CREATE OR REPLACE FUNCTION mesigo_journal_must_balance()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  debit_sum numeric;
  credit_sum numeric;
  currencies int;
BEGIN
  IF NEW.status::text <> 'POSTED' THEN
    RETURN NEW;
  END IF;
  SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0), COUNT(DISTINCT "currencyCode")
    INTO debit_sum, credit_sum, currencies
  FROM "JournalLine"
  WHERE "journalId" = NEW.id;
  IF debit_sum <> credit_sum OR debit_sum <= 0 THEN
    RAISE EXCEPTION 'journal not balanced';
  END IF;
  IF currencies <> 1 THEN
    RAISE EXCEPTION 'mixed currency journal blocked';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER journal_balanced
BEFORE UPDATE ON "Journal"
FOR EACH ROW EXECUTE FUNCTION mesigo_journal_must_balance();

CREATE OR REPLACE FUNCTION mesigo_policy_stays_unapproved()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.approved IS TRUE THEN
    RAISE EXCEPTION 'posting policy is not approved';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER posting_policy_locked
BEFORE INSERT OR UPDATE ON "PostingPolicy"
FOR EACH ROW EXECUTE FUNCTION mesigo_policy_stays_unapproved();

CREATE OR REPLACE FUNCTION mesigo_account_code_unapproved()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.code IS NOT NULL THEN
    RAISE EXCEPTION 'account code policy is not approved';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER account_code_locked
BEFORE INSERT OR UPDATE ON "Account"
FOR EACH ROW EXECUTE FUNCTION mesigo_account_code_unapproved();

CREATE OR REPLACE FUNCTION mesigo_fy_unapproved()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."fyApproved" IS TRUE THEN
    RAISE EXCEPTION 'financial year policy is not approved';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER fiscal_year_locked
BEFORE INSERT OR UPDATE ON "FiscalPeriod"
FOR EACH ROW EXECUTE FUNCTION mesigo_fy_unapproved();
