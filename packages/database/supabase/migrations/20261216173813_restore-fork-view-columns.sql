-- Stage 5 recreated views from upstream bodies and dropped fork columns.
-- salesOrderLines.lineNumber and quoteLines.lineNumber ride along on sl.*/ql.*
-- because those columns already exist when 20261121061712 creates the views.
-- The kanbans view is k.*; operation time basis stays on the schedule RPC
-- (20260602130000), not on this view.

-- customers: 20261121061712 lists columns and omitted contractCustomer.
CREATE OR REPLACE VIEW "customers" WITH(SECURITY_INVOKER=true) AS
  SELECT
    c.id,
    c."readableId",
    c.name,
    c."customerTypeId",
    c."customerStatusId",
    ctx."taxId",
    c."accountManagerId",
    c.logo,
    c.assignee,
    c."taxPercent",
    c."tags",
    c.website,
    c."companyId",
    c."createdAt",
    c."createdBy",
    c."updatedAt",
    c."updatedBy",
    c."customFields",
    c."currencyCode",
    c."salesContactId",
    c."defaultCc",
    ctx."vatNumber",
    ctx."eori",
    (
      SELECT COALESCE(
        jsonb_object_agg(
          eim."integration",
          CASE
            WHEN eim."metadata" IS NOT NULL THEN eim."metadata"
            ELSE to_jsonb(eim."externalId")
          END
        ) FILTER (WHERE eim."externalId" IS NOT NULL OR eim."metadata" IS NOT NULL),
        '{}'::jsonb
      )
      FROM "externalIntegrationMapping" eim
      WHERE eim."entityType" = 'customer' AND eim."entityId" = c.id
    ) AS "externalId",
    ct.name AS "type",
    cs.name AS "status",
    so.count AS "orderCount",
    pc."workPhone" AS "phone",
    pc."fax" AS "fax",
    c."partNumberDisplay",
    c."contractCustomer"
  FROM "customer" c
  LEFT JOIN "customerTax" ctx ON ctx."customerId" = c.id
  LEFT JOIN "customerType" ct ON ct.id = c."customerTypeId"
  LEFT JOIN "customerStatus" cs ON cs.id = c."customerStatusId"
  LEFT JOIN (
    SELECT
      "customerId",
      COUNT(*) AS "count"
    FROM "salesOrder"
    GROUP BY "customerId"
  ) so ON so."customerId" = c.id
  LEFT JOIN (
    SELECT DISTINCT ON (cc."customerId")
      cc."customerId",
      co."workPhone",
      co."fax"
    FROM "customerContact" cc
    INNER JOIN "contact" co ON co.id = cc."contactId"
    ORDER BY cc."customerId"
  ) pc ON pc."customerId" = c.id;

-- parts: 20261104063844 replaced the list view and dropped customerPartSummary.
CREATE OR REPLACE VIEW "parts" WITH (SECURITY_INVOKER=true) AS
SELECT
  li."active",
  li."assignee",
  li."defaultMethodType",
  li."sourcingType",
  li."description",
  li."itemTrackingType",
  li."name",
  li."replenishmentSystem",
  li."unitOfMeasureCode",
  li."notes",
  li."revision",
  li."readableId",
  li."readableIdWithRevision",
  li."id",
  p."companyId",
  CASE
    WHEN li."thumbnailPath" IS NULL AND mu."thumbnailPath" IS NOT NULL THEN mu."thumbnailPath"
    ELSE li."thumbnailPath"
  END as "thumbnailPath",
  mu."modelPath",
  mu."name" as "modelName",
  mu."size" as "modelSize",
  ps."supplierIds",
  uom.name as "unitOfMeasure",
  ir."revisions",
  p."customFields",
  p."tags",
  ic."itemPostingGroupId",
  (
    SELECT COALESCE(
      jsonb_object_agg(
        eim."integration",
        CASE
          WHEN eim."metadata" IS NOT NULL THEN eim."metadata"
          ELSE to_jsonb(eim."externalId")
        END
      ) FILTER (WHERE eim."externalId" IS NOT NULL OR eim."metadata" IS NOT NULL),
      '{}'::jsonb
    )
    FROM "externalIntegrationMapping" eim
    WHERE eim."entityType" = 'item' AND eim."entityId" = li.id
  ) AS "externalId",
  li."createdBy",
  li."createdAt",
  li."updatedBy",
  li."updatedAt",
  ss."supersessionMode",
  li."mpn",
  ps."suppliers",
  cpts."customerPartSummary"
FROM "part" p
CROSS JOIN LATERAL (
  SELECT i.*
  FROM "item" i
  WHERE i."readableId" = p."id" AND i."companyId" = p."companyId" AND i."type" = 'Part'
  ORDER BY
    i."active" DESC,
    CASE WHEN i."revision" = '0' OR i."revision" = '' OR i."revision" IS NULL THEN 0 ELSE 1 END DESC,
    i."createdAt" DESC NULLS LAST,
    i."id"
  LIMIT 1
) li
LEFT JOIN "modelUpload" mu ON mu.id = li."modelUploadId"
LEFT JOIN LATERAL (
  SELECT json_agg(
    json_build_object(
      'id', i.id,
      'revision', i."revision",
      'name', i."name",
      'description', i."description",
      'active', i."active",
      'createdAt', i."createdAt"
    ) ORDER BY
      CASE WHEN i."revision" = '0' OR i."revision" = '' OR i."revision" IS NULL THEN 0 ELSE 1 END,
      i."createdAt"
  ) as "revisions"
  FROM "item" i
  WHERE i."readableId" = p."id" AND i."companyId" = p."companyId" AND i."type" = 'Part'
) ir ON true
LEFT JOIN LATERAL (
  SELECT
    string_agg(sp."supplierPartId", ',' ORDER BY sp."supplierPartId") AS "supplierIds",
    array_agg(DISTINCT sp."supplierId") FILTER (WHERE sp."supplierId" IS NOT NULL) AS "suppliers"
  FROM "supplierPart" sp
  WHERE sp."itemId" = li.id AND sp."companyId" = li."companyId"
) ps ON true
LEFT JOIN "unitOfMeasure" uom ON uom.code = li."unitOfMeasureCode" AND uom."companyId" = li."companyId"
LEFT JOIN "itemCost" ic ON ic."itemId" = li.id
LEFT JOIN "itemSupersession" ss ON ss."itemId" = li.id AND ss."companyId" = li."companyId"
LEFT JOIN LATERAL (
  SELECT
    CASE
      WHEN COUNT(*) = 1 THEN MAX(
        cpti."customerPartId" || CASE
          WHEN cpti."customerPartRevision" IS NOT NULL AND btrim(cpti."customerPartRevision") <> '' THEN ' (' || cpti."customerPartRevision" || ')'
          ELSE ''
        END
      )
      ELSE string_agg(
        c."name" || ': ' || cpti."customerPartId" || CASE
          WHEN cpti."customerPartRevision" IS NOT NULL AND btrim(cpti."customerPartRevision") <> '' THEN ' (' || cpti."customerPartRevision" || ')'
          ELSE ''
        END,
        ' · ' ORDER BY c."name", cpti."customerPartId"
      )
    END AS "customerPartSummary"
  FROM "customerPartToItem" cpti
  INNER JOIN "customer" c ON c.id = cpti."customerId" AND c."companyId" = cpti."companyId"
  WHERE cpti."itemId" = li.id AND cpti."companyId" = li."companyId"
) cpts ON true;

-- quoteLines: 20261121061712 inner-joins item, so a quote-only part (quotePartId,
-- no item) disappears. quotePartId itself is on quoteLine and rides along on ql.*.
-- Drop first: quoteLine gained columns after the view was created, so CREATE
-- OR REPLACE would try to rename itemReadableId.
DROP VIEW IF EXISTS "quoteLines";
CREATE VIEW "quoteLines" WITH(SECURITY_INVOKER=true) AS (
  SELECT
    ql.*,
    COALESCE(i."readableIdWithRevision", qp."name") AS "itemReadableId",
    CASE
      WHEN i.id IS NOT NULL THEN
        CASE
          WHEN i."thumbnailPath" IS NULL AND mu."thumbnailPath" IS NOT NULL THEN mu."thumbnailPath"
          WHEN i."thumbnailPath" IS NULL AND imu."thumbnailPath" IS NOT NULL THEN imu."thumbnailPath"
          ELSE i."thumbnailPath"
        END
      WHEN qp.id IS NOT NULL THEN
        CASE
          WHEN qp."modelUploadId" IS NOT NULL AND imu."thumbnailPath" IS NOT NULL THEN imu."thumbnailPath"
          ELSE NULL
        END
      ELSE NULL
    END AS "thumbnailPath",
    COALESCE(mu.id, imu.id) AS "modelId",
    COALESCE(mu."autodeskUrn", imu."autodeskUrn") AS "autodeskUrn",
    COALESCE(mu."modelPath", imu."modelPath") AS "modelPath",
    COALESCE(mu."name", imu."name") AS "modelName",
    COALESCE(mu."size", imu."size") AS "modelSize",
    ic."unitCost" AS "unitCost"
  FROM "quoteLine" ql
  LEFT JOIN "item" i ON i.id = ql."itemId"
  LEFT JOIN "quotePart" qp ON qp.id = ql."quotePartId"
  LEFT JOIN "modelUpload" mu ON ql."modelUploadId" = mu."id"
  LEFT JOIN "itemCost" ic ON ic."itemId" = i.id
  LEFT JOIN "modelUpload" imu ON (i."modelUploadId" = imu.id OR qp."modelUploadId" = imu.id)
);

-- quoteLinePrices was last created in 20260811123619 with the same inner join.
DROP VIEW IF EXISTS "quoteLinePrices";
CREATE VIEW "quoteLinePrices" WITH(SECURITY_INVOKER=true) AS (
  SELECT
    ql.*,
    COALESCE(i."readableIdWithRevision", qp."name") AS "itemReadableId",
    CASE
      WHEN i.id IS NOT NULL THEN
        CASE
          WHEN i."thumbnailPath" IS NULL AND mu."thumbnailPath" IS NOT NULL THEN mu."thumbnailPath"
          WHEN i."thumbnailPath" IS NULL AND imu."thumbnailPath" IS NOT NULL THEN imu."thumbnailPath"
          ELSE i."thumbnailPath"
        END
      WHEN qp.id IS NOT NULL THEN
        CASE
          WHEN qp."modelUploadId" IS NOT NULL AND imu."thumbnailPath" IS NOT NULL THEN imu."thumbnailPath"
          ELSE NULL
        END
      ELSE NULL
    END AS "thumbnailPath",
    COALESCE(mu.id, imu.id) AS "modelId",
    COALESCE(mu."autodeskUrn", imu."autodeskUrn") AS "autodeskUrn",
    COALESCE(mu."modelPath", imu."modelPath") AS "modelPath",
    COALESCE(mu."name", imu."name") AS "modelName",
    COALESCE(mu."size", imu."size") AS "modelSize",
    ic."unitCost" AS "unitCost",
    qlp."quantity" AS "qty",
    qlp."unitPrice",
    CASE
      WHEN q."revisionId" > 0 THEN q."quoteId" || '-' || q."revisionId"::text
      ELSE q."quoteId"
    END AS "quoteReadableId",
    q."createdAt" AS "quoteCreatedAt",
    q."customerId"
  FROM "quoteLine" ql
  INNER JOIN "quote" q ON q.id = ql."quoteId"
  LEFT JOIN "item" i ON i.id = ql."itemId"
  LEFT JOIN "quotePart" qp ON qp.id = ql."quotePartId"
  LEFT JOIN "modelUpload" mu ON ql."modelUploadId" = mu."id"
  LEFT JOIN "itemCost" ic ON ic."itemId" = i.id
  LEFT JOIN "modelUpload" imu ON (i."modelUploadId" = imu.id OR qp."modelUploadId" = imu.id)
  LEFT JOIN "quoteLinePrice" qlp ON qlp."quoteLineId" = ql.id
);
