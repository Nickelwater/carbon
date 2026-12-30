-- 20261015005926 inserted customerPartSummary before unitOfMeasure.
-- PostgreSQL cannot remove that column with CREATE OR REPLACE (42P16).
-- Only retire this layout. The next migration recreates parts with the
-- lateral queries, and 20261216173813 appends the summary at the end.
-- Leave databases that already ran the lateral migration untouched.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = to_regclass('public.parts')
      AND attnum = 21
      AND attname = 'customerPartSummary'
      AND NOT attisdropped
  ) THEN
    DROP VIEW public.parts;
  END IF;
END $$;
