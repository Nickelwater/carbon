// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { carbon, respond } from "@carbon/api/carbon.server";
import { requirePermissions } from "@carbon/auth/auth.server";
import { validator } from "@carbon/form";
import { trigger } from "@carbon/jobs";
import { redirect } from "@carbon/utils";
import { msg } from "@lingui/core/macro";
import type { ActionFunctionArgs } from "react-router";
import { NewRecordPage } from "~/components/NewRecordPage";
import { partValidator } from "~/modules/items/items.models";
import { upsertItemCustomerPart } from "~/modules/items/items.service";
import { PartForm } from "~/modules/items/ui/Parts";
import { setCustomFields } from "~/utils/form";
import type { Handle } from "~/utils/handle";
import { newRecordMeta } from "~/utils/meta";
import { path } from "~/utils/path";

export const meta = newRecordMeta("Part");

export const handle: Handle = {
  breadcrumb: msg`Parts`,
  to: path.to.parts,
  module: "items"
};

export async function action(args: ActionFunctionArgs) {
  const input = await validator(partValidator).request(args);
  if ("invalid" in input) return input.invalid;
  const api = await carbon(args.request);
  const result = await api.items.createPart({
    ...input.data,
    customFields: input.formData && setCustomFields(input.formData)
  });
  if (result.error || !result.data) {
    if (input.formData?.get("type") === "modal") return result;
    return respond(args.request, result).redirect(path.to.parts);
  }

  // The part is created by createPart. The quote-part form still attaches a
  // customer cross-reference and kicks off model optimization afterwards.
  const { client, companyId, userId } = await requirePermissions(args.request, {
    create: "parts"
  });

  if (input.data.modelUploadId) {
    trigger("model-optimize", {
      modelId: input.data.modelUploadId,
      companyId,
      userId
    });
  }

  const formData = input.formData;
  const newPartCustomerId = formData?.get("newPartCustomerId") as string | null;
  const newPartCustomerPartId = formData?.get("newPartCustomerPartId") as
    | string
    | null;
  const newPartCustomerPartRevision = formData?.get(
    "newPartCustomerPartRevision"
  ) as string | null;

  if (newPartCustomerId?.trim() && newPartCustomerPartId?.trim()) {
    await upsertItemCustomerPart(client, {
      itemId: result.data.id,
      customerId: newPartCustomerId.trim(),
      customerPartId: newPartCustomerPartId.trim(),
      customerPartRevision: newPartCustomerPartRevision?.trim() ?? "",
      companyId
    });
  }

  if (formData?.get("type") === "modal") return result;

  throw redirect(path.to.part(result.data.id));
}

export default function PartsNewRoute() {
  const initialValues = {
    id: "",
    revision: "0",
    name: "",
    description: "",
    itemTrackingType: "Inventory" as "Inventory",
    replenishmentSystem: "Buy" as "Buy",
    defaultMethodType: "Pull from Inventory" as "Pull from Inventory",
    unitOfMeasureCode: "EA",
    unitCost: 0,
    lotSize: 0,
    active: true,
    shelfLifeCalculateFromBom: false
  };

  return (
    <NewRecordPage>
      <PartForm initialValues={initialValues} />
    </NewRecordPage>
  );
}
