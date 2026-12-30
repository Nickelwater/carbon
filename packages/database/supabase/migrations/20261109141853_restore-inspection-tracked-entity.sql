-- Copy the fork inspectionTrackedEntity rows onto the table
-- 20261109141852 just created, then drop the renamed copy.

DO $$
BEGIN
  IF to_regclass('public."inspectionTrackedEntityBeforeManual"') IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO "inspectionTrackedEntity" (
    "id",
    "inspectionId",
    "trackedEntityId",
    "companyId",
    "createdBy",
    "createdAt",
    "updatedBy",
    "updatedAt"
  )
  SELECT
    "id",
    "inspectionId",
    "trackedEntityId",
    "companyId",
    "createdBy",
    "createdAt",
    "updatedBy",
    "updatedAt"
  FROM "inspectionTrackedEntityBeforeManual";

  DROP TABLE "inspectionTrackedEntityBeforeManual";
END $$;
