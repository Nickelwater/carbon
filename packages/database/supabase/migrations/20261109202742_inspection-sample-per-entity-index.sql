-- A batch inspection samples one tracked entity more than once. The index
-- added by 20261109202741 allows only one sample per entity per inspection.
-- Restore the fork index, which includes sampleIndex.

DROP INDEX IF EXISTS "inspectionSample_inspectionId_trackedEntityId_key";

CREATE UNIQUE INDEX IF NOT EXISTS "inspectionSample_entity_sample_idx"
  ON "inspectionSample" ("inspectionId", "trackedEntityId", "sampleIndex", "companyId")
  WHERE "trackedEntityId" IS NOT NULL;
