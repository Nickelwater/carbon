-- Lot is its own migration. ADD VALUE cannot run in the transaction that
-- uses the new label, and 20261109141327 adds 'Manual' immediately after
-- this file. This stamp sits after 20261109140000 (the type is created
-- there) and before that Manual addition.

ALTER TYPE "inspectionSourceDocument" ADD VALUE IF NOT EXISTS 'Lot';
