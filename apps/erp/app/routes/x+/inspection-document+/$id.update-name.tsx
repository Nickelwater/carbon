// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { carbon } from "@carbon/api/carbon.server";
import { requirePermissions } from "@carbon/auth/auth.server";
import { validator } from "@carbon/form";
import type { ActionFunctionArgs } from "react-router";
import { z } from "zod";

export async function action(args: ActionFunctionArgs) {
  const input = await validator(
    z.object({ drawingNumber: z.string().optional() })
  ).request(args, { params: ["id"] });
  if ("invalid" in input) return input.invalid;

  // Fork inspection documents are versioned: only a Draft can be renamed.
  const { client, companyId } = await requirePermissions(args.request, {
    update: "quality"
  });
  const existing = await client
    .from("inspectionDocument")
    .select("status")
    .eq("id", input.params.id)
    .eq("companyId", companyId)
    .maybeSingle();
  if (existing.data?.status !== "Draft") {
    return {
      error: {
        category: "rule" as const,
        message: "Only draft inspection documents can be edited",
        status: 400
      }
    };
  }

  const api = await carbon(args.request);
  return api.quality.setInspectionDocumentDrawingNumber({
    id: input.params.id,
    drawingNumber: input.data.drawingNumber
  });
}
