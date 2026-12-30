-- Existing Lot rows take sourceDocument = 'Lot'. This file is its own
-- transaction so it can use the value added by 20261109141300. It sorts
-- before 20261109141327, which adds 'Manual'. inspectionLot stays.

DO $$
BEGIN
  IF to_regclass('public."inspectionLot"') IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inspection'
      AND column_name = 'type'
  ) THEN
    RETURN;
  END IF;

  UPDATE "inspection" i
  SET
    "sourceDocument" = 'Lot',
    "sourceDocumentId" = l."jobId",
    "sourceDocumentLineId" = l."jobOperationId",
    "sourceDocumentReadableId" = j."jobId"
  FROM "inspectionLot" l
  LEFT JOIN "job" j
    ON j."id" = l."jobId"
   AND j."companyId" = l."companyId"
  WHERE l."inspectionId" = i."id"
    AND l."companyId" = i."companyId"
    AND i."type" = 'Lot'
    AND i."sourceDocument" IS NULL;
END $$;
