-- 20261109141852 creates inspectionTrackedEntity. The fork generic model
-- already created that table, with the same rows and a composite foreign key
-- back to inspection. Rename it out of the way so the upstream file can
-- create its table, indexes, and constraints under the original names.
-- 20261109141853 copies the rows onto the new table.

DO $$
DECLARE
  r record;
BEGIN
  IF to_regclass('public."inspectionTrackedEntity"') IS NULL THEN
    RETURN;
  END IF;

  ALTER TABLE "inspectionTrackedEntity"
    RENAME TO "inspectionTrackedEntityBeforeManual";

  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public."inspectionTrackedEntityBeforeManual"'::regclass
      AND conname LIKE 'inspectionTrackedEntity%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public."inspectionTrackedEntityBeforeManual" RENAME CONSTRAINT %I TO %I',
      r.conname,
      'bm_' || r.conname
    );
  END LOOP;

  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'i'
      AND c.relname LIKE 'inspectionTrackedEntity%'
  LOOP
    EXECUTE format(
      'ALTER INDEX public.%I RENAME TO %I',
      r.relname,
      'bm_' || r.relname
    );
  END LOOP;
END $$;
