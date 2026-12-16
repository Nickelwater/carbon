-- Fork inspection adoption.
--
-- Ordering: hand-stamped 20261109140000 so this file sorts after
-- 20261106213428_backflush-skips-non-inventory.sql and before
-- 20261109141327_manual-inspection-source.sql. That next file adds 'Manual'
-- to inspectionSourceDocument, so the type has to exist already.
-- pnpm db:migrate:new would stamp today and sort after it, and Supabase
-- would skip this file. Do not edit 20260717170708 or 20260722132135.
--
-- 'Lot' is not added here. ADD VALUE cannot run in the transaction that
-- uses it, and the Lot backfill is a later file. sourceDocument stays
-- nullable so those rows can sit unset. inspectionReceipt, inspectionLot,
-- inspectionInProcess, itemInspectionPolicy, and inspectionDependency stay.

-- The fork status enums keep their labels. Only the type names change,
-- and only when the upstream name is still free.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inboundInspectionStatus')
     AND NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inspectionStatusType') THEN
    ALTER TYPE "inboundInspectionStatus" RENAME TO "inspectionStatusType";
  END IF;

  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inboundInspectionSampleStatus')
     AND NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inspectionSampleStatusType') THEN
    ALTER TYPE "inboundInspectionSampleStatus" RENAME TO "inspectionSampleStatusType";
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inspectionSourceDocument') THEN
    CREATE TYPE "inspectionSourceDocument" AS ENUM ('Receipt', 'Job Operation');
  END IF;
END $$;

ALTER TABLE "inspection"
  ADD COLUMN IF NOT EXISTS "sourceDocument" "inspectionSourceDocument",
  ADD COLUMN IF NOT EXISTS "sourceDocumentId" TEXT,
  ADD COLUMN IF NOT EXISTS "sourceDocumentLineId" TEXT,
  ADD COLUMN IF NOT EXISTS "sourceDocumentReadableId" TEXT;

-- Inbound rows take the receipt. In-process rows take the job operation.
-- Lot rows are left alone. A row that already has a source is left alone.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inspection'
      AND column_name = 'type'
  ) THEN
    RETURN;
  END IF;

  IF to_regclass('public."inspectionReceipt"') IS NOT NULL THEN
    UPDATE "inspection" i
    SET
      "sourceDocument" = 'Receipt',
      "sourceDocumentId" = r."receiptId",
      "sourceDocumentLineId" = r."receiptLineId",
      "sourceDocumentReadableId" = rc."receiptId"
    FROM "inspectionReceipt" r
    LEFT JOIN "receipt" rc
      ON rc."id" = r."receiptId"
     AND rc."companyId" = r."companyId"
    WHERE r."inspectionId" = i."id"
      AND r."companyId" = i."companyId"
      AND i."type" = 'Inbound'
      AND i."sourceDocument" IS NULL;
  END IF;

  IF to_regclass('public."inspectionInProcess"') IS NOT NULL THEN
    UPDATE "inspection" i
    SET
      "sourceDocument" = 'Job Operation',
      "sourceDocumentId" = p."jobId",
      "sourceDocumentLineId" = p."jobOperationId",
      "sourceDocumentReadableId" = j."jobId"
    FROM "inspectionInProcess" p
    LEFT JOIN "job" j
      ON j."id" = p."jobId"
     AND j."companyId" = p."companyId"
    WHERE p."inspectionId" = i."id"
      AND p."companyId" = i."companyId"
      AND i."type" = 'InProcess'
      AND i."sourceDocument" IS NULL;
  END IF;
END $$;

-- Same lookups the upstream source-document model added. Not the unique
-- index: a fork in-process inspection is not one-per-operation, and Lot
-- rows are filled in by the next file.
CREATE INDEX IF NOT EXISTS "inspection_sourceDocumentId_idx"
  ON "inspection" ("sourceDocumentId");
CREATE INDEX IF NOT EXISTS "inspection_sourceDocument_idx"
  ON "inspection" ("sourceDocument");
