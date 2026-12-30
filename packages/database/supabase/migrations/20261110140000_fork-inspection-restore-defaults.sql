-- Old company backups predate these fork columns. A restore inserts the
-- backup's rows with triggers off, so a required column with no default
-- rejects the row.
--
-- inspection.type falls back to Inbound, the original receipt inspection.
-- documentFamilyId is filled by trigger_set_inspection_document_family_id on a
-- normal insert; a restore leaves it null and a later update can set it.

ALTER TABLE "inspection"
  ALTER COLUMN "type" SET DEFAULT 'Inbound';

ALTER TABLE "inspectionDocument"
  ALTER COLUMN "documentFamilyId" DROP NOT NULL;
