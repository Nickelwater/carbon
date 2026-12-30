// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { authorize } from "@carbon/auth/auth.server";
import { getCarbonServiceRole } from "@carbon/auth/client.server";
import {
  loadSalesInvoiceDocument,
  renderSalesInvoicePdf
} from "@carbon/lib/sales-invoice-document.server";
import { getPreferenceHeaders } from "@carbon/utils/headers";
import type { LoaderFunctionArgs } from "react-router";
import { resolveSalesInvoiceCustomerReferences } from "~/modules/invoicing/invoicing.service";
import { getSalesOrdersByIds } from "~/modules/sales/sales.service";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const { client, companyId, companyGroupId } = await authorize(request, {
    "invoicing.salesInvoices": "View"
  });

  const { id } = params;
  if (!id) throw new Error("Could not find id");

  const { locale } = getPreferenceHeaders(request);

  const { pdfProps, fileName } = await loadSalesInvoiceDocument({
    client,
    // Tax reads need other pages' view; the invoice page's view is checked above.
    taxClient: getCarbonServiceRole(),
    companyId,
    companyGroupId,
    invoiceId: id,
    locale
  });

  // An invoice can bill more than one sales order. The shared loader already
  // collects their numbers; this overlays each order's customer reference
  // onto the header and onto the lines that came from that order.
  const linkedSalesOrderIds = Array.from(
    new Set(
      (pdfProps.salesInvoiceLines ?? [])
        .map((line) => line.salesOrderId)
        .filter((salesOrderId): salesOrderId is string => Boolean(salesOrderId))
    )
  );

  let customerReference = pdfProps.salesInvoice?.customerReference ?? undefined;
  let lineCustomerReferences: Record<string, string> = {};
  if (linkedSalesOrderIds.length > 0) {
    const salesOrders = await getSalesOrdersByIds(client, linkedSalesOrderIds);
    const customerReferences = resolveSalesInvoiceCustomerReferences(
      pdfProps.salesInvoiceLines ?? [],
      salesOrders.data ?? [],
      pdfProps.salesInvoice?.customerReference
    );
    customerReference = customerReferences.headerCustomerReference;
    lineCustomerReferences = customerReferences.lineCustomerReferences;
  }

  const body = await renderSalesInvoicePdf({
    ...pdfProps,
    customerReference,
    lineCustomerReferences
  });

  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="${fileName}"`
  });
  return new Response(new Uint8Array(body), { status: 200, headers });
}
