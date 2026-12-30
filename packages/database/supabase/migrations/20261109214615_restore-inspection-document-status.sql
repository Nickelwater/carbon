-- Put back Draft and Archived plans after 20261109214614 marked every
-- existing plan Active. That file's views select inspectionDocument.*, so
-- they pin statusBeforeVersionMerge until they are dropped. Recreate them
-- from that file once the temporary column is gone. documentFamilyId stays.

DROP VIEW IF EXISTS "inspectionPlanParts";
DROP VIEW IF EXISTS "inspectionDocuments";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'inspectionDocument'
      AND column_name = 'statusBeforeVersionMerge'
  ) THEN
    UPDATE "inspectionDocument"
    SET "status" = "statusBeforeVersionMerge"::"inspectionDocumentStatus"
    WHERE "statusBeforeVersionMerge" IN ('Draft', 'Archived');

    ALTER TABLE "inspectionDocument" DROP COLUMN "statusBeforeVersionMerge";
  END IF;
END $$;

CREATE VIEW "inspectionDocuments" WITH (SECURITY_INVOKER=true) AS
  SELECT
    d.*,
    i."readableIdWithRevision" AS "partReadableId"
  FROM "inspectionDocument" d
  LEFT JOIN "item" i ON i."id" = d."partId";

CREATE VIEW "inspectionPlanParts" WITH (SECURITY_INVOKER=true) AS
  WITH "versions" AS (
    SELECT
      d.*,
      COALESCE(d."rootInspectionDocumentId", d."id") AS "groupId"
    FROM "inspectionDocument" d
  ),
  "latest" AS (
    SELECT DISTINCT ON ("groupId", "companyId")
      v.*,
      (
        SELECT jsonb_agg(
          jsonb_build_object('id', o."id", 'version', o."version", 'status', o."status")
          ORDER BY o."version" DESC
        )
        FROM "versions" o
        WHERE o."groupId" = v."groupId" AND o."companyId" = v."companyId"
      ) AS "versionList"
    FROM "versions" v
    ORDER BY "groupId", "companyId", v."version" DESC, v."createdAt" DESC
  )
  SELECT
    d."partId" AS "id",
    d."companyId",
    i."readableIdWithRevision" AS "partReadableId",
    i."name" AS "partName",
    COUNT(*)::INTEGER AS "planCount",
    string_agg(COALESCE(d."name", d."fileName"), ' ') AS "planNames",
    jsonb_agg(
      jsonb_build_object(
        'id', d."id",
        'name', COALESCE(d."name", d."fileName"),
        'modelUploadId', d."modelUploadId",
        'version', d."version",
        'status', d."status",
        'versions', d."versionList",
        'createdBy', d."createdBy",
        'createdAt', d."createdAt"
      )
      ORDER BY COALESCE(d."name", d."fileName"), d."id"
    ) AS "plans",
    MIN(d."createdAt") AS "createdAt",
    MAX(COALESCE(d."updatedAt", d."createdAt")) AS "updatedAt",
    ic."itemPostingGroupId",
    p."tags"
  FROM "latest" d
  JOIN "item" i ON i."id" = d."partId"
  LEFT JOIN "itemCost" ic ON ic."itemId" = i."id"
  LEFT JOIN "part" p ON p."id" = i."readableId" AND p."companyId" = i."companyId"
  GROUP BY
    d."partId",
    d."companyId",
    i."readableIdWithRevision",
    i."name",
    ic."itemPostingGroupId",
    p."tags";

-- Fork families still archive their other Active version in the database.
-- Upstream versions archive through activateInspectionDocumentVersion.
DROP TRIGGER IF EXISTS trigger_archive_other_inspection_documents
  ON "inspectionDocument";

CREATE TRIGGER trigger_archive_other_inspection_documents
  AFTER UPDATE OF status ON "inspectionDocument"
  FOR EACH ROW
  EXECUTE FUNCTION archive_other_inspection_documents();
