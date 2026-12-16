-- 20261109214614 creates inspectionDocumentStatus and adds status and
-- rootInspectionDocumentId. The fork version migration already created that
-- type and the status column, so those statements would fail. Move the
-- current status aside, drop the column and the type, and let that file
-- add them again. documentFamilyId stays: it is the lineage of plans
-- created before rootInspectionDocumentId.

DROP VIEW IF EXISTS "inspectionDocuments";
DROP VIEW IF EXISTS "inspectionPlanParts";

DROP TRIGGER IF EXISTS trigger_archive_other_inspection_documents
  ON "inspectionDocument";

DROP INDEX IF EXISTS "inspectionDocument_documentFamilyId_companyId_status_idx";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inspectionDocument'
      AND column_name = 'status'
  ) THEN
    ALTER TABLE "inspectionDocument"
      ADD COLUMN IF NOT EXISTS "statusBeforeVersionMerge" TEXT;
    UPDATE "inspectionDocument"
    SET "statusBeforeVersionMerge" = "status"::text
    WHERE "statusBeforeVersionMerge" IS NULL;
    ALTER TABLE "inspectionDocument" DROP COLUMN "status";
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'inspectionDocumentStatus'
  ) THEN
    DROP TYPE "inspectionDocumentStatus";
  END IF;
END $$;
