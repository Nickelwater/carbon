// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { error } from "@carbon/auth";
import { authorize } from "@carbon/auth/auth.server";
import { getCarbonServiceRole } from "@carbon/auth/client.server";
import { flash } from "@carbon/auth/session.server";
import { validationError, validator } from "@carbon/form";
import { redirect } from "@carbon/utils/redirect";
import type { ActionFunctionArgs } from "react-router";
import {
  isQuoteLocked,
  newQuotePartLineValidator,
  quoteLineValidator
} from "~/modules/sales/sales.models";
import {
  calculatePricesForQuantities,
  getQuote,
  upsertQuoteLine,
  upsertQuotePart
} from "~/modules/sales/sales.service";
import { requireCompanyRecord } from "~/modules/shared/shared.service";
import { getDatabaseClient } from "~/services/database.server";
import { setCustomFields } from "~/utils/form";
import { requireUnlocked } from "~/utils/lockedGuard.server";
import { path } from "~/utils/path";

export async function action(args: ActionFunctionArgs) {
  // Quote-only parts use a different validator than catalog lines. Peek the
  // form so the catalog path can still read the body.
  const peeked = await args.request.clone().formData();
  if (peeked.get("partSource") === "quotePart") {
    return createQuotePartLine(args);
  }

  const input = await validator(quoteLineValidator).request(args, {
    params: ["quoteId"]
  });
  if ("invalid" in input) return input.invalid;
  const { quoteId } = input.params;
  const formData = input.formData ?? new FormData();
  const { api } = await authorize(args.request);
  const result = await api.sales.createQuoteLine({
    ...input.data,
    // The form posts the field: an empty one is a cleared code. A caller
    // that does not takes the quote's default.
    taxCodeId: formData.has("taxCodeId")
      ? (input.data.taxCodeId ?? "")
      : undefined,
    // The URL quote, not the form's copy.
    quoteId,
    customFields: setCustomFields(formData),
    acknowledged: formData.get("acknowledged") === "true"
  });
  // An error is toasted; the violation modal reads `violations`.
  if (!result.data) return result;
  if ("violations" in result.data) return result.data;
  const { quoteLineId, warning } = result.data;
  // The line exists: open it, saying what could not be priced.
  throw redirect(
    path.to.quoteLine(quoteId, quoteLineId),
    warning ? await flash(args.request, error(null, warning)) : undefined
  );
}

/** A quote line for a part that exists only on this quote. */
async function createQuotePartLine({ request, params }: ActionFunctionArgs) {
  const { companyId, userId } = await authorize(request, {
    "sales.quotes": "Create"
  });
  const { quoteId } = params;
  if (!quoteId) throw new Error("Could not find quoteId");

  // The line is inserted with the service role, which bypasses RLS: the quote
  // must belong to this company.
  const serviceRole = getCarbonServiceRole();
  await requireCompanyRecord(serviceRole, "quote", companyId, {
    id: quoteId
  });

  const { client: viewClient } = await authorize(request, {
    "sales.quotes": "View"
  });
  const quote = await getQuote(viewClient, quoteId);
  await requireUnlocked({
    request,
    isLocked: isQuoteLocked(quote.data?.status),
    redirectTo: path.to.quote(quoteId),
    message: "Cannot modify a locked quote. Reopen it first."
  });

  const formData = await request.formData();
  const validation = await validator(newQuotePartLineValidator).validate(
    formData
  );
  if (validation.error) {
    return validationError(validation.error);
  }
  const d = validation.data;

  const createQuotePart = await upsertQuotePart(serviceRole, {
    quoteId,
    name: d.quotePartName,
    description: d.quotePartDescription ?? undefined,
    defaultMethodType: d.defaultMethodType,
    unitOfMeasureCode: d.unitOfMeasureCode ?? undefined,
    modelUploadId: d.modelUploadId ?? undefined,
    companyId,
    createdBy: userId
  });
  if (createQuotePart.error || !createQuotePart.data?.id) {
    throw redirect(
      path.to.quote(quoteId),
      await flash(
        request,
        error(
          createQuotePart.error ?? new Error("Quote part not created"),
          "Failed to create quote part."
        )
      )
    );
  }
  const quotePartId = createQuotePart.data.id;

  const createQuotationLine = await upsertQuoteLine(serviceRole, {
    quoteId,
    quotePartId,
    status: d.status,
    description: d.quotePartDescription?.trim()
      ? d.quotePartDescription
      : d.quotePartName,
    methodType: d.defaultMethodType,
    unitOfMeasureCode: d.unitOfMeasureCode ?? "EA",
    quantity: d.quantity,
    taxPercent: d.taxPercent,
    customerPartId: d.customerPartId ?? undefined,
    customerPartRevision: d.customerPartRevision ?? undefined,
    companyId,
    createdBy: userId,
    customFields: setCustomFields(formData)
  });
  if (createQuotationLine.error) {
    throw redirect(
      path.to.quote(quoteId),
      await flash(
        request,
        error(createQuotationLine.error, "Failed to create quote line.")
      )
    );
  }

  const quoteLineId = createQuotationLine.data.id;
  if (d.defaultMethodType === "Make to Order") {
    const priceResult = await calculatePricesForQuantities(
      serviceRole,
      getDatabaseClient(),
      quoteId,
      quoteLineId,
      d.quantity ?? [1],
      userId
    );
    if (priceResult?.error) {
      throw redirect(
        path.to.quoteLine(quoteId, quoteLineId),
        await flash(
          request,
          error(
            priceResult.error,
            "Quote line created but failed to seed pricing."
          )
        )
      );
    }
  }

  throw redirect(path.to.quoteLine(quoteId, quoteLineId));
}
