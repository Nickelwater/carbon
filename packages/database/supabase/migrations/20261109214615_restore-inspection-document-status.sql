-- Put back Draft and Archived plans after 20261109214614 marked every
-- existing plan Active. documentFamilyId is unchanged.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inspectionDocument'
      AND column_name = 'statusBeforeVersionMerge'
  ) THEN
    RETURN;
  END IF;

  UPDATE "inspectionDocument"
  SET "status" = "statusBeforeVersionMerge"::"inspectionDocumentStatus"
  WHERE "statusBeforeVersionMerge" IN ('Draft', 'Archived');

  ALTER TABLE "inspectionDocument" DROP COLUMN "statusBeforeVersionMerge";
END $$;

-- Fork families still archive their other Active version in the database.
-- Upstream versions archive through activateInspectionDocumentVersion.
DROP TRIGGER IF EXISTS trigger_archive_other_inspection_documents
  ON "inspectionDocument";

CREATE TRIGGER trigger_archive_other_inspection_documents
  AFTER UPDATE OF status ON "inspectionDocument"
  FOR EACH ROW
  EXECUTE FUNCTION archive_other_inspection_documents();
