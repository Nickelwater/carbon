# Upstream sync — implementation plan

**Spec:** none. The user asked for a sync plan on 2026-12-15.
**Branch:** `merge/upstream-2026-12-15`, cut from `main` at `98e2d0d938`.
**Upstream tip:** `upstream/main` at `5b68bc7227` (2026-12-15).
**Merge base:** `70c8ba8e31` (2026-10-06). Upstream is 1,254 commits ahead. The fork is 81 commits ahead.

## Decisions

| Topic | Decision |
| --- | --- |
| Inspection model | Adopt upstream `inspection`. Port fork-only inspection behavior onto it. |
| Split | Five merges. Each merge is conflict-free and typechecks before the next merge. |
| Schema apply | One `crbn migrate` after stage 4. A second after stage 5. |
| Why schema waits | Stage 3 already has `20261109234253_item-tracking-type-change.sql`. That version sorts after `20261109141327`. A migrate at stage 3 makes Supabase skip the inspection migrations that arrive in stage 4. |

Do not rewrite an applied migration. Do not rebuild a database. Ask the user before `crbn migrate`.

## Fork behavior to keep

Keep these. Upstream does not replace them.

| Area | Keep |
| --- | --- |
| Shipping | 4×6 labels, ZPL raster, box labels, `itemPackaging`, multi-batch tracking, pack-list PDF, shipment picking, multi-sales-order shipments |
| Sales | Quote parts, promote quote part, `contractCustomer`, line numbers on quotes and sales orders |
| Production | Operation time basis, machine-primary operations, parts per cycle, tool life, kanban operation quantity |
| Dev | `crbn up --lan`, LAN hibernate wake, portless skip |
| Print | `runPrintJob` server-only subpath, per-package print jobs |

## Stage tips

Merge these commits, in order. Each is an ancestor of `upstream/main`.

| Stage | Tip | Subject | Conflicts vs `main` |
| --- | --- | --- | --- |
| 1 | `f782ba51d2` | CAD upload API and signed webhooks (#1949) | 56 |
| 2 | `6984e529d8` | One service function for route, API, tool, workflow (#1937) | 95 |
| 3 | `52079eef0c` | Modals and drawers animate closed (#2163) | 138 |
| 4 | `a9955b6c14` | Manual inspections and plan versions (#2179) | 140 |
| 5 | `5b68bc7227` | `upstream/main` | 167 |

Counts are against current `main`. After stage 1, later merges only add the new files.

## Progress

- [x] Task 1: Tag `main` and cut the merge branch
- [x] Task 2: Merge stage 1
- [x] Task 3: Resolve the 56 stage-1 files
- [x] Task 4: Merge stage 2 and re-home deleted fork edits
- [x] Task 5: Merge stage 3 and re-apply LAN mode
- [x] Task 6: Write the inspection adoption migration
- [x] Task 7: Merge stage 4 and port fork inspection behavior
- [x] Task 8: Ask the user to migrate through stage 4
- [x] Task 9: Merge stage 5 and move the fork onto the new toolchain
- [x] Task 10: Repair views that upstream recreated
- [ ] Task 11: Ask the user to migrate stage 5 and regenerate types
- [ ] Task 12: Typecheck and test the touched packages
- [ ] Task 13: Update `FORK.md`

## Dependencies

Tasks run in order from 1 to 13. Each task needs the one before it.

---

## Task 1: Tag `main` and cut the merge branch

**Depends on:** none
**Files:**
- Modify: none

**Steps:**
1. Read `.claude/skills/resolving-merge-conflicts/SKILL.md`.
2. Confirm `git status` is clean.
3. Confirm `git rev-parse main` prints `98e2d0d938c00b38f467045e8acdff738c17c985`.
4. If `main` moved, STOP. Do not improvise.
5. Run `git tag fork-pre-upstream-2026-12-15 main`.
6. Run `git checkout -b merge/upstream-2026-12-15 main`.

**Verify:**
```bash
git rev-parse --abbrev-ref HEAD
git rev-parse fork-pre-upstream-2026-12-15
# Expected: merge/upstream-2026-12-15
# Expected: 98e2d0d938c00b38f467045e8acdff738c17c985
```

**Out of scope:** Do not push. Do not merge yet.

---

## Task 2: Merge stage 1

**Depends on:** Task 1
**Files:**
- Modify: the 56 files git marks conflicted

**Steps:**
1. Run `git merge --no-ff f782ba51d2 -m "Merge upstream through f782ba51d2 (stage 1)"`.
2. Do not abort the merge.
3. Read `FORK.md` before you edit a conflict.

**Verify:**
```bash
git diff --name-only --diff-filter=U | wc -l
# Expected: 56
```

**Out of scope:** Do not run `crbn migrate`. Do not resolve files in this task.

---

## Task 3: Resolve the 56 stage-1 files

**Depends on:** Task 2
**Files:**
- Modify: every path below

Use one rule per file. For a file under "Read both", keep both behaviors. If one hunk cannot keep both, STOP and report that hunk.

**Take neither side. Regenerate later.**

- `packages/database/src/types.ts`
- `packages/database/src/swagger-docs-schema.ts`
- `apps/erp/app/routes/api+/mcp+/lib/tool-manifest.digest.json`
- `pnpm-lock.yaml` — take upstream, then run `pnpm install`

**Keep the fork behavior. Replay an upstream fix onto it.**

- `apps/erp/app/modules/inventory/ui/Shipments/ShipmentForm/ShipmentForm.tsx`
- `apps/erp/app/modules/inventory/ui/Shipments/ShipmentLines.tsx`
- `apps/erp/app/routes/x+/shipment+/$shipmentId.tsx`
- `apps/erp/app/routes/x+/shipment+/$shipmentId.details.tsx`
- `apps/erp/app/routes/file+/shipment+/$id[.]pdf.tsx`
- `packages/documents/src/pdf/blocks/packingSlip/HeaderBlock.tsx`
- `packages/documents/src/zpl/index.ts`
- `packages/documents/src/utils/sales-order.ts`
- `apps/erp/app/modules/sales/ui/Quotes/QuoteLineForm.tsx`
- `apps/erp/app/modules/sales/ui/Quotes/QuoteBillOfProcess.tsx`
- `apps/erp/app/modules/sales/ui/SalesOrder/SalesOrderLineForm.tsx`
- `apps/erp/app/modules/sales/ui/SalesOrder/SalesOrderExplorer.tsx`
- `apps/erp/app/modules/sales/ui/SalesOrder/SalesOrderHeader.tsx`
- `apps/erp/app/modules/sales/ui/SalesOrder/SalesOrderSummary.tsx`
- `apps/erp/app/modules/invoicing/ui/SalesInvoice/SalesInvoiceExplorer.tsx`
- `apps/erp/app/modules/invoicing/ui/SalesInvoice/SalesInvoiceHeader.tsx`
- `apps/erp/app/routes/x+/sales-invoice+/$invoiceId.tsx`
- `apps/erp/app/routes/x+/sales-invoice+/$invoiceId.post.tsx`
- `apps/erp/app/routes/file+/sales-invoice+/$id[.]pdf.tsx`
- `apps/erp/app/modules/items/ui/Item/BillOfProcess.tsx`
- `apps/erp/app/modules/items/ui/Parts/PartsTable.tsx`
- `apps/erp/app/routes/x+/part+/new.tsx`
- `apps/erp/app/routes/x+/tool+/$itemId.details.tsx`
- `apps/erp/app/modules/production/ui/Jobs/JobBillOfProcess.tsx`
- `apps/erp/app/modules/production/ui/Schedule/Kanban/components/ItemCard.tsx`
- `apps/erp/app/modules/production/ui/Schedule/Kanban/components/JobCard.tsx`
- `apps/mes/app/components/Kanban/components/ItemCard.tsx`
- `apps/mes/app/components/JobOperation/JobOperation.tsx`
- `apps/mes/app/components/JobOperation/components/Controls.tsx`
- `apps/mes/app/components/JobOperation/components/QuantityModal.tsx`
- `apps/mes/app/routes/x+/complete.tsx`
- `apps/mes/app/routes/x+/event.tsx`
- `apps/mes/app/routes/x+/start.$operationId.tsx`
- `apps/erp/app/modules/inventory/ui/Inventory/InventoryStorageUnits.tsx`
- `packages/dev/src/commands/up.ts`
- `packages/dev/src/env.ts`
- `packages/utils/src/index.ts` — keep the fork re-exports. Stage 5 deletes this file.

**Read both hunks.**

- `README.md`
- `apps/erp/app/components/Avatar.tsx`
- `apps/erp/app/modules/settings/ui/Approvals/ApprovalRules.ee.tsx`
- `apps/erp/app/modules/settings/ui/Approvals/ApprovalRulesUpgradeOverlay.ee.tsx`
- `apps/erp/app/routes/x+/settings+/approval-rules.tsx`
- `apps/erp/app/routes/x+/settings+/approval-rules.new.tsx`
- `apps/erp/app/modules/shared/shared.models.ts`
- `apps/erp/app/modules/shared/shared.service.ts`
- `apps/erp/app/utils/path.ts`
- `apps/erp/vite.config.ts`
- `apps/mes/vite.config.ts`
- `packages/ee/src/approvals/models.ts`
- `packages/env/src/index.ts`
- `packages/form/src/components/Boolean.tsx`
- `packages/react/src/index.tsx`

**Steps:**
1. Resolve every file with the rule above.
2. Search the branch for `<<<<<<<`. Expected: no matches.
3. Stage the resolutions. Do not commit until the verify command passes.
4. Run `pnpm install`.
5. Commit the merge.

**Verify:**
```bash
git diff --name-only --diff-filter=U
pnpm exec turbo run typecheck --filter=erp --filter=@carbon/documents --filter=@carbon/dev
# Expected: no unmerged paths
# Expected: typecheck exits 0
```

**Out of scope:** Do not run `crbn migrate`. Do not start stage 2.

---

## Task 4: Merge stage 2 and re-home deleted fork edits

**Depends on:** Task 3
**Files:**
- Modify: the 39 paths that first conflict at `6984e529d8`
- Upstream deleted these. The fork still edits them:
  - `packages/server-functions/package.json`
  - `packages/server-functions/src/convert/index.ts`
  - `packages/server-functions/src/reschedule/index.ts`
  - `packages/server-functions/src/trigger-rework/index.ts`
  - `scripts/lib/service-metadata.ts`
  - `apps/erp/app/modules/settings/labelLogo.server.ts`

**Steps:**
1. Run `git merge --no-ff 6984e529d8 -m "Merge upstream through 6984e529d8 (stage 2)"`.
2. Accept the upstream deletion of `packages/server-functions` and `scripts/lib/service-metadata.ts`.
3. Run `git diff 70c8ba8e31 98e2d0d938 -- packages/server-functions scripts/lib/service-metadata.ts apps/erp/app/modules/settings/labelLogo.server.ts`.
4. Find the upstream file that now holds each changed function. Search `upstream` at `6984e529d8`.
5. Re-apply only the fork hunks onto those upstream files.
6. If a fork hunk has no upstream home, STOP and report the hunk.
7. Resolve the other 33 paths. Keep fork behavior from the table in this plan. Take the upstream call shape from #1937.
8. Quality files in this stage (`quality.service.ts`, `quality.server.ts`, inspection routes) stay on the fork schema until Task 7.
9. Search for `<<<<<<<`. Stage the resolutions. Run `pnpm install`. Commit.

**Verify:**
```bash
git diff --name-only --diff-filter=U
pnpm exec turbo run typecheck --filter=erp --filter=@carbon/jobs
# Expected: no unmerged paths
# Expected: typecheck exits 0
```

**Out of scope:** Do not port inspection onto the upstream schema here. Do not migrate.

---

## Task 5: Merge stage 3 and re-apply LAN mode

**Depends on:** Task 4
**Files:**
- Modify: the 43 paths that first conflict at `52079eef0c`
- LAN mode lives in `packages/dev/src/commands/up.ts` and `packages/dev/src/env.ts` (already merged in Task 3). This stage also conflicts:
  - `packages/dev/bin/crbn`
  - `packages/dev/src/main.ts`
  - `packages/dev/src/ui.ts`
  - `packages/dev/src/worktree.ts`
  - `packages/dev/src/services/apps.ts`
  - `packages/dev/src/services/hibernate.ts`
  - `packages/dev/README.md`
  - `packages/dev/vite.d.ts`

**Steps:**
1. Run `git merge --no-ff 52079eef0c -m "Merge upstream through 52079eef0c (stage 3)"`.
2. Take upstream's `crbn` structure from #2166 and #2149.
3. Re-apply `--lan`, the hibernate wake, and the portless skip onto that structure.
4. If `--lan` cannot sit on the new CLI, STOP and report the command gap.
5. Resolve document and PDF conflicts. Keep the fork pack-list layout and ZPL raster. Take upstream template editing (#2150) and printer routing.
6. Resolve `packages/planning/src/scheduling/duration-calculator.ts`. Keep fork operation time basis. Take upstream schedule fixes.
7. Resolve the remaining files with the same rule as Task 3.
8. Search for `<<<<<<<`. Run `pnpm install`. Commit.

**Verify:**
```bash
git diff --name-only --diff-filter=U
pnpm exec turbo run typecheck --filter=@carbon/dev --filter=@carbon/documents --filter=@carbon/planning --filter=erp
# Expected: no unmerged paths
# Expected: typecheck exits 0
```

**Out of scope:** Do not run `crbn migrate` after this commit.

---

## Task 6: Write the inspection adoption migration

**Depends on:** Task 5
**Files:**
- Create: `packages/database/supabase/migrations/20261109140000_adopt-upstream-inspection.sql`

The timestamp is hand-picked. `pnpm db:migrate:new` would stamp today. A stamp of today sorts after the inspection migrations. This file must sort after `20261106213428`. It must sort before `20261109141327`.

**Steps:**
1. Read fork `20260717170708_generic-inspection-model.sql` and the guarded fork copy of `20260722132135_inspections-refactor.sql`.
2. Read upstream `20260722132135_inspections-refactor.sql` at `upstream/main`.
3. Write one migration that makes a fork database match the upstream shape that `20261109141327` expects.
4. Rename `inboundInspectionStatus` to `inspectionStatusType` when the new name is absent.
5. Rename `inboundInspectionSampleStatus` to `inspectionSampleStatusType` when the new name is absent.
6. Create `inspectionSourceDocument` with values `Receipt` and `Job Operation` when the type is absent.
7. On `inspection`, add `sourceDocument`, `sourceDocumentId`, `sourceDocumentLineId`, and `sourceDocumentReadableId` when the columns are absent.
8. Backfill `type = 'Inbound'` from `inspectionReceipt` into `sourceDocument = 'Receipt'`.
9. Backfill `type = 'InProcess'` from `inspectionInProcess` into `sourceDocument = 'Job Operation'`.
10. Leave `type = 'Lot'` rows in place. Do not drop them. Task 7 gives them a home.
11. Do not drop `inspectionReceipt`, `inspectionLot`, `inspectionInProcess`, `itemInspectionPolicy`, or `inspectionDependency` in this file.
12. If `inspection` still has required fork columns that upstream `ALTER`s will reject, STOP and report the column.
13. Add a header comment that names this ordering rule.

**Verify:**
```bash
ls packages/database/supabase/migrations/20261109140000_adopt-upstream-inspection.sql
# Expected: the file exists
# Expected: no CREATE or ALTER uses a name that 20261109141327 drops
```

**Out of scope:** Do not edit `20260717170708` or `20260722132135`. Do not add enum value `Lot` in this file. `ADD VALUE` cannot run in the transaction that uses it.

---

## Task 7: Merge stage 4 and port fork inspection behavior

**Depends on:** Task 6
**Files:**
- Modify: `apps/erp/app/modules/quality/**`, inspection routes, MES inspection screens
- Create: `packages/database/supabase/migrations/20261109141300_inspection-source-lot.sql`
- Stage 4 adds two conflicted paths plus `apps/erp/app/modules/settings/ui/Quality/index.ts`:
  - `apps/erp/app/modules/quality/ui/InspectionDocument/InspectionDocumentHeader.tsx`
  - `apps/erp/app/routes/x+/inspection-document+/$id.delete.tsx`

**Steps:**
1. Run `git merge --no-ff a9955b6c14 -m "Merge upstream through a9955b6c14 (stage 4)"`.
2. For quality files, take the upstream schema and the upstream screens.
3. Create `20261109141300_inspection-source-lot.sql`. It only runs `ALTER TYPE "inspectionSourceDocument" ADD VALUE IF NOT EXISTS 'Lot'`.
4. Point fork Lot inspections at `sourceDocument = 'Lot'`.
5. Point in-process gating at `sourceDocument = 'Job Operation'`.
6. Keep `itemInspectionPolicy`. Point it at upstream `inspection`.
7. Compare fork job hold with upstream unit hold (`20261124083714` arrives in stage 5). Keep the fork hold until that merge, then drop it if upstream refuses the same actions.
8. Keep SPC. Retarget its reads to upstream `inspection` and `inspectionSample`.
9. Compare fork inspection-document versions with upstream plan versions (`20261109214614`). Keep the fork table only for a behavior upstream does not have.
10. Keep part-file attach on inspection documents if upstream has no equivalent.
11. Port lot disposition amounts onto `acceptedQuantity` and `acceptedUnitIds`.
12. Search for `<<<<<<<`. Commit the merge and the new SQL file.

**Verify:**
```bash
git diff --name-only --diff-filter=U
pnpm exec turbo run typecheck --filter=erp --filter=mes
# Expected: no unmerged paths
# Expected: typecheck exits 0
```

**Out of scope:** Do not drop fork inspection tables in this task. A later migration can drop them after the port reads no longer use them.

---

## Task 8: Ask the user to migrate through stage 4

**Depends on:** Task 7
**Files:**
- Modify: none, until the migrate reports a view that lost fork columns

**Steps:**
1. Stop. Ask the user to run the migrate on a staging database.
2. Ask the user to list versions on disk that are missing from `schema_migrations`.
3. Keep only versions less than `20261006124134`.
4. The expected missing set is only these three files:
   - `20261006021134_mes-hide-outside-processing.sql`
   - `20261006021541_clear-outside-processing-work-centers.sql`
   - `20261006023219_batchable-operations-exclude-outside-processing.sql`
5. If the missing set is larger, STOP.
6. Ask the user to apply that set with `--include-all`.
7. Ask the user to run `crbn migrate` for the remaining files.
8. If a view recreate drops a fork column, write a new migration.
9. Fork that view from its newest body. Add the fork columns back.
10. Create the file with `pnpm db:migrate:new`.
11. Known recreates already in this range:
   - `20261006220201_revenue-recognition-core.sql` recreates `salesOrderLines`. Restore `lineNumber`.
   - `20261012232517_kanban-replenishment-level.sql` recreates `kanbans`. Restore the operation time basis columns.
12. Also check `quoteLines`, `parts`, and `customers`.
13. Restore `contractCustomer` and the quote-part columns if a recreate dropped them.

**Verify:**
```bash
# User reports: crbn migrate exits 0 on staging
# Expected: schema_migrations contains 20261109140000 and 20261109141327
```

**Out of scope:** Do not run the migrate yourself. Do not point it at production.

---

## Task 9: Merge stage 5 and move the fork onto the new toolchain

**Depends on:** Task 8
**Files:**
- Modify: the 27 paths that first conflict between `a9955b6c14` and `5b68bc7227`
- Delete: `packages/utils/src/index.ts` (upstream deletes it in `829a020b6d`)
- Toolchain at the tip: Node `>=26.14.0`, `pnpm@12.24.0`, `oxfmt`, `oxlint`. Biome is gone. Forms run on RVF 8.

**Steps:**
1. Install Node 26.14 or newer before this merge's install.
2. Run `git merge --no-ff upstream/main -m "Merge upstream/main through 5b68bc7227 (stage 5)"`.
3. Move fork re-exports off `packages/utils/src/index.ts` onto `@carbon/utils/<file>` imports. Then accept the deletion.
4. Accept the deletion of `.ai/lessons.md` only if upstream moved the lessons. If upstream deleted them, keep the fork file.
5. Keep `.claude/rules/issue-module.md` if the fork rule is still true. Otherwise take the upstream replacement.
6. Resolve item, production, print, and form conflicts. Keep fork fields (`itemPackaging`, time basis, tool life). Take upstream Money formatting and RVF 8 form APIs.
7. Resolve `packages/documents/src/labels/labelLogo.ts`. Re-apply the fork logo hunk from `labelLogo.server.ts` if Task 4 did not already land it.
8. Resolve `packages/database/src/authz/manifest.ts`. Keep the fork inspection grants from `20261006124134`. Take upstream page permissions.
9. Search for `biome-ignore` in fork-owned files. Replace each with the oxlint equivalent.
10. Run `pnpm install` with pnpm 12. Commit.

**Verify:**
```bash
git diff --name-only --diff-filter=U
node -v
pnpm -v
# Expected: no unmerged paths
# Expected: node v26.14 or newer
# Expected: pnpm 12.24.0
```

**Out of scope:** Do not typecheck the whole repo. Do not migrate yet.

---

## Task 10: Repair views that upstream recreated

**Depends on:** Task 9
**Files:**
- Create: one new migration from `pnpm db:migrate:new restore-fork-view-columns` if any view lost a fork column

These stage-5 migrations recreate views:

- `20261117063412_delivery-date-check.sql` recreates `salesOrderLines`
- `20261119231542_multi-jurisdiction-tax.sql` recreates `quoteLines` and `salesOrderLines`
- `20261121061712_customer-part-number-display.sql` recreates `quoteLines` and `salesOrderLines`
- `20261028191437_kanban-readable-id.sql` recreates `kanbans` (this file arrived in stage 3)

**Steps:**
1. Open the newest `CREATE VIEW` for `salesOrderLines`, `quoteLines`, `kanbans`, `parts`, and `customers`.
2. Compare each view with the fork columns in `FORK.md` migrations.
3. If a fork column is missing, write one new migration that recreates that view from the newest body plus the fork columns.
4. Use `pnpm db:migrate:new`. Do not hand-pick the timestamp. The newest file on the branch is already `20261215132728`.
5. If no column is missing, do not add a migration.

**Verify:**
```bash
# Expected: each fork column below is in the newest CREATE VIEW, or in the new migration
# salesOrderLines.lineNumber
# customers.contractCustomer
# kanbans operation time basis columns
# quoteLines quote-part columns
```

**Out of scope:** Do not edit an upstream migration file to put the columns back.

---

## Task 11: Ask the user to migrate stage 5 and regenerate types

**Depends on:** Task 10
**Files:**
- Modify: `packages/database/src/types.ts` via the generator
- Modify: `packages/database/src/swagger-docs-schema.ts` via the generator

**Steps:**
1. Ask the user to run `crbn migrate` on the same staging database.
2. Wait for exit 0.
3. Run `pnpm run generate:types`.
4. Regenerate the swagger schema with the repo's existing script. Do not hand-edit it.
5. Commit the generated files.

**Verify:**
```bash
pnpm exec turbo run typecheck --filter=@carbon/database
# Expected: exit 0
```

**Out of scope:** Do not hand-edit `types.ts`.

---

## Task 12: Typecheck and test the touched packages

**Depends on:** Task 11
**Files:**
- Modify: none, unless a check fails

**Steps:**
1. Run the typecheck command below.
2. Run the test command below.
3. Run `pnpm exec oxfmt --check` on the files this branch changed, if oxfmt is the formatter at the tip.
4. Fix a failure that this merge caused. Do not fix a failure that already exists on `fork-pre-upstream-2026-12-15`.

**Verify:**
```bash
pnpm exec turbo run typecheck --filter=erp --filter=mes --filter=@carbon/documents --filter=@carbon/jobs --filter=@carbon/dev --filter=@carbon/utils --filter=@carbon/form
pnpm exec turbo run test --filter=@carbon/utils --filter=@carbon/documents --filter=erp
# Expected: both exit 0
```

**Out of scope:** Do not run `pnpm typecheck` with no filter. It runs out of memory.

---

## Task 13: Update `FORK.md`

**Depends on:** Task 12
**Files:**
- Modify: `FORK.md`

**Steps:**
1. Add a history row for 2026-12-15. Name the tag `fork-pre-upstream-2026-12-15` and the five stage tips.
2. Record that inspection now uses upstream `inspection` plus fork `sourceDocument = 'Lot'`.
3. Remove the note that `20260722132135` stays guarded. The adoption migration replaces that guard on existing databases.
4. Keep the fork inventory rows that this plan still keeps.

**Verify:**
```bash
git diff -- FORK.md | head
# Expected: a 2026-12-15 history row is present
```

**Out of scope:** Do not push. Do not open a pull request unless the user asks.
