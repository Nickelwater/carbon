// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { assertIsPost } from "@carbon/auth";
import { authorize } from "@carbon/auth/auth.server";
import { getCarbonServiceRole } from "@carbon/auth/client.server";
import {
  cyclesToParts,
  normalizePartsPerCycle
} from "@carbon/utils/parts-per-cycle";
import type { ActionFunctionArgs } from "react-router";
import { completeOperationQuantity } from "#/services/complete.server";
import { getDatabaseClient } from "#/services/database.server";
import { erpPosting } from "#/services/erp";
import { accrueToolLifeForOperation } from "#/services/tool-life.service";

export async function action({ request }: ActionFunctionArgs) {
  assertIsPost(request);
  const { client, companyId, userId, permissions } = await authorize(request);
  const formData = await request.formData();
  const parts = await recordedParts(formData, companyId);
  const result = await completeOperationQuantity(
    {
      client,
      serviceRole: getCarbonServiceRole(),
      db: getDatabaseClient,
      post: erpPosting
    },
    { request: replay(request, formData), companyId, userId, permissions }
  );
  if (quantityWasRecorded(result)) {
    const jobOperationId = formData.get("jobOperationId");
    if (typeof jobOperationId === "string" && jobOperationId) {
      await accrueToolLifeForOperation(
        getCarbonServiceRole(),
        jobOperationId,
        parts,
        "complete",
        userId
      );
    }
  }
  return result;
}

/** A cycle entry is stored as parts. Piece entries are left as posted. */
async function recordedParts(formData: FormData, companyId: string) {
  const raw = Number(formData.get("quantity"));
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  const jobOperationId = formData.get("jobOperationId");
  if (typeof jobOperationId !== "string" || !jobOperationId) return raw;
  const jobOperation = await getCarbonServiceRole()
    .from("jobOperation")
    .select("*")
    .eq("id", jobOperationId)
    .eq("companyId", companyId)
    .maybeSingle();
  const cycle = jobOperation.data as {
    partsPerCycle?: unknown;
    timeBasis?: string | null;
  } | null;
  const partsPerCycle = normalizePartsPerCycle(cycle?.partsPerCycle);
  const timeBasis = cycle?.timeBasis ?? "Piece";
  if (formData.get("quantityUnit") === "cycles" || timeBasis === "Cycle") {
    const parts = cyclesToParts(raw, partsPerCycle);
    formData.set("quantity", String(parts));
    return parts;
  }
  return raw;
}

function replay(request: Request, formData: FormData) {
  const headers = new Headers(request.headers);
  headers.delete("content-type");
  headers.delete("content-length");
  return new Request(request.url, {
    method: request.method,
    headers,
    body: formData
  });
}

/** Accrue only after the extracted write succeeded. An empty body is a refusal. */
function quantityWasRecorded(result: unknown) {
  if (result instanceof Response) {
    return result.status >= 200 && result.status < 400;
  }
  if (!result || typeof result !== "object" || !("data" in result)) {
    return false;
  }
  const init = "init" in result ? result.init : undefined;
  const status =
    init &&
    typeof init === "object" &&
    "status" in init &&
    typeof init.status === "number"
      ? init.status
      : 200;
  if (status >= 400) return false;
  const body = (result as { data: unknown }).data;
  if (Array.isArray(body)) return body.length > 0;
  if (!body || typeof body !== "object") return false;
  if ("alreadyRecorded" in body || "fieldErrors" in body) return false;
  return Object.keys(body).length > 0;
}
