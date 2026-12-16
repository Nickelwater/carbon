// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { error } from "@carbon/auth";
import { authorize } from "@carbon/auth/auth.server";
import { getCarbonServiceRole } from "@carbon/auth/client.server";
import { rejectCrossSiteNavigation } from "@carbon/auth/middleware/security.server";
import { flash } from "@carbon/auth/session.server";
import { holdsGate } from "@carbon/database/access";
import { redirect } from "@carbon/utils/redirect";
import type { LoaderFunctionArgs } from "react-router";
import { getDatabaseClient } from "#/services/database.server";
import { erpPosting } from "#/services/erp";
import { startOperationByScan } from "#/services/kanban-scan.server";
import { autoIssuePermanentTools } from "#/services/tool-life.service";
import { path } from "#/utils/path";

export async function loader({ request, params }: LoaderFunctionArgs) {
  // Writes on GET: a link on another site must not trigger it.
  rejectCrossSiteNavigation(request);
  const { userId, companyId, permissions } = await authorize(request, {});
  const { operationId } = params;
  if (!operationId) throw new Error("Operation ID is required");

  const autoIssue = await autoIssuePermanentTools(
    getCarbonServiceRole(),
    operationId,
    userId
  );
  if (autoIssue.error) {
    throw redirect(
      path.to.operation(operationId),
      await flash(
        request,
        error(autoIssue.error, "Failed to auto-issue permanent tools")
      )
    );
  }
  const issueErrors = autoIssue.data.errors ?? [];
  if (issueErrors.length > 0) {
    throw redirect(
      path.to.operation(operationId),
      await flash(
        request,
        error(
          issueErrors[0]?.message ?? "Permanent tool issue failed",
          "Cannot start operation"
        )
      )
    );
  }

  return startOperationByScan(
    {
      client: getCarbonServiceRole(),
      db: getDatabaseClient,
      post: erpPosting,
      requireMachinePermission: () =>
        authorize(request, { "production.jobs": "Create" }),
      permitted: (gate) => holdsGate(permissions, gate, companyId)
    },
    { request, companyId, userId, operationId }
  );
}
