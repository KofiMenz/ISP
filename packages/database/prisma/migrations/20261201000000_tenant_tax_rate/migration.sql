-- Add configurable tax rate to Tenant (Ghana e-VAT etc. — never hardcoded)
ALTER TABLE "Tenant" ADD COLUMN "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0;
