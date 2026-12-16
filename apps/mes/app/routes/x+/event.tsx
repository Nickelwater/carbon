// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { assertIsPost, error } from "@carbon/auth";
import { authorize } from "@carbon/auth/auth.server";
import { getCarbonServiceRole } from "@carbon/auth/client.server";
import { flash } from "@carbon/auth/session.server";
import { holdsGate } from "@carbon/database/access";
import { redirect } from "@carbon/utils/redirect";
import { data, type ActionFunctionArgs } from "react-router";
import { getDatabaseClient } from "#/services/database.server";
import { productionEventAction } from "#/services/production-event.server";
import { assignSerialNumberOnFirstTouch } from "#/services/serial-number.server";
import { autoIssuePermanentTools } from "#/services/tool-life.service";
import { path, requestReferrer } from "#/utils/path";

export async function action(args: ActionFunctionArgs) {
  const result = await startOrEnd(args);
  // A press before the page hydrates submits the start/stop form as a full
  // page POST, which would leave the operator on this resource route with a
  // bare JSON body. Send them back to the page they came from, keeping the
  // flash cookie, so the outcome shows as a toast there.
  if (args.request.headers.get("Sec-Fetch-Mode") === "navigate") {
    const headers =
      result instanceof Response ? result.headers : result.init?.headers;
    throw redirect(requestReferrer(args.request) ?? path.to.operations, {
      headers
    });
  }
  return result;
}

async function startOrEnd({ request }: ActionFunctionArgs) {
  assertIsPost(request);
  const { client, companyId, userId, permissions } = await authorize(
    request,
    {}
  );
  const formData = await request.formData();
  if (formData.get("action") === "Start") {
    const jobOperationId = formData.get("jobOperationId");
    if (typeof jobOperationId === "string" && jobOperationId) {
      const refused = await refusePermanentToolIssue(
        request,
        jobOperationId,
        userId
      );
      if (refused) return refused;
    }
  }
  return productionEventAction(
    {
      client,
      serviceRole: getCarbonServiceRole(),
      db: getDatabaseClient,
      permitted: async (gate) => holdsGate(permissions, gate, companyId),
      numberUnit: assignSerialNumberOnFirstTouch
    },
    { request: replay(request, formData), companyId, userId }
  );
}

/** Permanent tools have to be issued before a Start. A failure stays on the page. */
async function refusePermanentToolIssue(
  request: Request,
  jobOperationId: string,
  userId: string
) {
  const autoIssue = await autoIssuePermanentTools(
    getCarbonServiceRole(),
    jobOperationId,
    userId
  );
  if (autoIssue.error) {
    return data(
      {},
      await flash(
        request,
        error(autoIssue.error, "Failed to auto-issue permanent tools")
      )
    );
  }
  const issueErrors = autoIssue.data.errors ?? [];
  if (issueErrors.length > 0) {
    return data(
      {},
      await flash(
        request,
        error(
          issueErrors[0]?.message ?? "Permanent tool issue failed",
          "Cannot start operation"
        )
      )
    );
  }
  return null;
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
