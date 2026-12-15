import { assertIsPost, error, success } from "@carbon/auth";
import { requirePermissions } from "@carbon/auth/auth.server";
import { flash } from "@carbon/auth/session.server";
import type { ActionFunctionArgs } from "react-router";
import { redirect } from "react-router";
import invariant from "tiny-invariant";
import { dispositionInspection } from "~/modules/quality/quality.service";
import { getDatabaseClient } from "~/services/database.server";
import { getParams, path } from "~/utils/path";

export async function action({ request, params }: ActionFunctionArgs) {
  assertIsPost(request);
  const { companyId, userId } = await requirePermissions(request, {
    update: "quality",
    role: "employee"
  });
  const { id } = params;
  invariant(id, "id is required");

  const result = await dispositionInspection(getDatabaseClient(), {
    id,
    decision: "Accept",
    companyId,
    dispositionedBy: userId
  });

  if (result.error) {
    throw redirect(
      path.to.lotInspection(id),
      await flash(request, error(result.error, "Failed to accept lot"))
    );
  }

  throw redirect(
    `${path.to.lotInspections}?${getParams(request)}`,
    await flash(request, success("Lot accepted"))
  );
}
