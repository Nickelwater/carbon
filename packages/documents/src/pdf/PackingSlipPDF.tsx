// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import type { Database } from "@carbon/database";
import type { JSONContent } from "@carbon/react";
import type { DocumentTemplate, ResolvedSection } from "../template";
import {
  documentValues,
  packingSlipTexts,
  resolveTemplate,
  type ValueCollector
} from "../template";
import type { PDF } from "../types";
import type { PartNumberDisplay } from "../utils/part-number";
import { resolveRegistrationLine } from "../utils/shared";
import { documentChrome } from "./blocks/documentChrome";
import { DocumentPage } from "./blocks/DocumentPage";
import type {
  PackingSlipData,
  PackingSlipDocumentType,
  PackingSlipRentalUnit,
  PackingSlipTrackedEntity
} from "./blocks/packingSlip";
import {
  buildPackingSlipVars,
  packingSlipBlockRegistry
} from "./blocks/packingSlip";

interface PackingSlipProps extends PDF {
  valueCollector?: ValueCollector;
  customer:
    | Database["public"]["Tables"]["customer"]["Row"]
    | Database["public"]["Tables"]["supplier"]["Row"];
  customerReference?: string;
  lineCustomerReferences?: Record<string, string>;
  linePurchaseOrderLines?: Record<string, string>;
  lineCustomerParts?: Record<string, { partNumber: string; revision: string }>;
  sourceDocument?: string;
  sourceDocumentId?: string;
  shipment: Database["public"]["Tables"]["shipment"]["Row"];
  shipmentLines: Database["public"]["Views"]["shipmentLines"]["Row"][];
  shippingAddress: Database["public"]["Tables"]["address"]["Row"] | null;
  soldToAddress?: Database["public"]["Tables"]["address"]["Row"] | null;
  paymentTerm: { id: string; name: string };
  shippingMethod: { id: string; name: string };
  terms: JSONContent;
  trackedEntitiesByLine: Record<string, PackingSlipTrackedEntity[]>;
  rentalUnits?: PackingSlipRentalUnit[];
  thumbnails?: Record<string, string | null>;
  template?: DocumentTemplate | null;
  sections?: Record<string, ResolvedSection>;
  /** Which title prints, and what the customer reference is called. */
  documentType?: PackingSlipDocumentType;
  /**
   * Title of an unedited packing slip. A saved template title replaces it.
   * Delivery tickets and receiving reports use their template titles.
   */
  title?: string;
  /** The Edit document modal's unsaved display choice for every line. */
  partNumberDisplayDraft?: PartNumberDisplay;
}

const PackingSlipPDF = ({
  valueCollector,
  company,
  customer,
  meta,
  customerReference,
  lineCustomerReferences,
  linePurchaseOrderLines,
  lineCustomerParts,
  sourceDocument,
  sourceDocumentId,
  shipment,
  shipmentLines,
  shippingAddress,
  soldToAddress,
  terms,
  paymentTerm,
  shippingMethod,
  title = "Pack List",
  documentType = "packingSlip",
  locale,
  trackedEntitiesByLine,
  rentalUnits,
  thumbnails,
  template,
  sections = {},
  partNumberDisplayDraft
}: PackingSlipProps) => {
  const resolved = resolveTemplate("packingSlip", template);
  const { theme, settings, footerSectionId } = resolved;

  const values = documentValues(settings.valueEdits, valueCollector);
  const vars = values.document(
    buildPackingSlipVars({
      shipment,
      customer,
      customerReference,
      sourceDocument,
      sourceDocumentId,
      shippingAddress,
      shippingMethod,
      paymentTerm,
      company,
      locale
    })
  );
  const chrome = documentChrome({
    texts: packingSlipTexts.document,
    template: resolved,
    vars,
    sections
  });
  const { dt, documentNumber, headerOptions } = chrome;
  const templatedTitle = dt(
    documentType === "deliveryTicket"
      ? "rentalTitle"
      : documentType === "receivingReport"
        ? "receivingReportTitle"
        : "title"
  );
  // An unedited packing slip prints "Pack List". A saved template title,
  // and delivery tickets and receiving reports, print the template text.
  const documentTitle =
    documentType === "packingSlip" && settings.text?.title == null
      ? title
      : templatedTitle;

  const registration = resolveRegistrationLine({
    company,
    footerSectionId,
    sections,
    settings,
    vars
  });

  const data: PackingSlipData = {
    documentTitle,
    documentNumber,
    company,
    locale,
    customer,
    customerReference,
    lineCustomerReferences,
    linePurchaseOrderLines,
    lineCustomerParts,
    documentType,
    sourceDocument,
    sourceDocumentId,
    shipment,
    shipmentLines,
    shippingAddress,
    soldToAddress,
    paymentTerm,
    shippingMethod,
    terms,
    trackedEntitiesByLine,
    rentalUnits,
    thumbnails,
    theme,
    sections,
    values,
    vars,
    headerOptions,
    partNumberDisplayDraft
  };

  return (
    <DocumentPage
      chrome={{ ...chrome, documentTitle }}
      template={resolved}
      meta={meta}
      keywords="packing slip"
      footerDocumentId={shipment?.shipmentId}
      footerLabel={registration.label}
      showRegistrationLine={registration.show}
      registry={packingSlipBlockRegistry}
      data={data}
    />
  );
};

export default PackingSlipPDF;
