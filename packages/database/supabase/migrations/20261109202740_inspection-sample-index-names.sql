-- 20261109202741 creates inspectionSample_trackedEntityId_idx. The fork
-- generic model already created that index, so the later CREATE INDEX would
-- fail on the name. Drop it here and let that file recreate it.
--
-- The fork also allows several samples of one tracked entity (sampleIndex).
-- 20261109202742 drops the one-row unique index that file adds, and puts the
-- per-sample index back.

DROP INDEX IF EXISTS "inspectionSample_trackedEntityId_idx";
