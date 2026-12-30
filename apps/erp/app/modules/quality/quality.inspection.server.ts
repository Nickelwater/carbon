// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import type { Database } from "@carbon/database";
import { inspectionDependencyStatus } from "@carbon/database/lifecycle";
import { errResult, type Result } from "@carbon/database/quality";
import { getDatabaseClient } from "~/services/database.server";

/**
 * Marks a required inspection dependency as Waived. Lives outside
 * `quality.server.ts` because that file is the quality service-function
 * module, and every export there has to be a service function.
 */
export async function waiveInspectionDependency(args: {
  dependencyId: string;
  reason: string;
  companyId: string;
  userId: string;
}): Promise<Result<{ id: string }>> {
  const { dependencyId, reason, companyId, userId } = args;
  if (!reason?.trim()) {
    return errResult("A reason is required to waive a dependency");
  }

  const db = getDatabaseClient();
  const nowIso = new Date().toISOString();

  try {
    const current = await db
      .selectFrom("inspectionDependency" as any)
      .select("status" as any)
      .where("id" as any, "=", dependencyId)
      .where("companyId" as any, "=", companyId)
      .executeTakeFirst();

    const updated = await db
      .updateTable("inspectionDependency" as any)
      .set({
        status: "Waived",
        waivedBy: userId,
        waivedAt: nowIso,
        waiveReason: reason,
        updatedBy: userId,
        updatedAt: nowIso
      } as any)
      .where("id" as any, "=", dependencyId)
      .where("companyId" as any, "=", companyId)
      .where("status" as any, "in", inspectionDependencyStatus.from("Waived"))
      .returning(["id"] as any)
      .executeTakeFirst();

    if (!updated) {
      const status = (
        current as
          | {
              status: Database["public"]["Enums"]["inspectionDependencyStatus"];
            }
          | undefined
      )?.status;
      return errResult(
        status
          ? inspectionDependencyStatus.refusal(status, "Waived")
          : "Dependency not found"
      );
    }

    return { data: { id: (updated as any).id }, error: null };
  } catch (err) {
    return errResult(
      err instanceof Error ? err.message : "Failed to waive dependency"
    );
  }
}
