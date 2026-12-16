// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { ValidatedForm } from "@carbon/form";
import { Trans, useLingui } from "@lingui/react/macro";
import type { z } from "zod";
import { ShippingLabelPrintButton } from "~/components";
import {
  Combobox,
  Customer,
  CustomFormFields,
  DefaultDisabledSubmit,
  Hidden,
  Input,
  Location,
  Select,
  ShippingMethod
} from "~/components/Form";
import { usePermissions } from "~/hooks";
import type { shipmentStatusType } from "~/modules/inventory/inventory.models";
// From the models file, not the module barrel: the barrel re-exports this
// form, and the cycle left `ShipmentForm` read before it was defined in dev.
import {
  shipmentSourceDocumentType,
  shipmentValidator
} from "~/modules/inventory/inventory.models";
import type {
  ShipmentLine,
  ShipmentSourceDocument
} from "~/modules/inventory/types";
import { path } from "~/utils/path";
import useShipmentForm from "./useShipmentForm";

type ShipmentFormProps = {
  initialValues: z.infer<typeof shipmentValidator>;
  status: (typeof shipmentStatusType)[number];
  shipmentLines: ShipmentLine[];
  onCustomerIdChange?: (customerId: string | undefined) => void;
  onSourceDocumentChange?: (sourceDocument: ShipmentSourceDocument) => void;
};

const formId = "shipment-form";

/**
 * The shipment's own fields, laid flat under its header. Posting locks where
 * it ships from and what it ships; tracking stays editable. A sales-order
 * shipment picks a customer instead of one order, so lines can come from
 * several orders.
 */
const ShipmentForm = ({
  initialValues,
  status,
  shipmentLines,
  onCustomerIdChange,
  onSourceDocumentChange
}: ShipmentFormProps) => {
  const permissions = usePermissions();
  const { t } = useLingui();
  const {
    locationId,
    sourceDocument,
    sourceDocuments,
    setLocationId,
    setSourceDocument
  } = useShipmentForm({ status, initialValues });

  const isSalesOrderSource = sourceDocument === "Sales Order";
  const isPosted = status === "Posted";
  const isRental = initialValues.sourceDocument === "Rental Agreement";
  // A contract delivery is made from its contract and keeps it.
  const isContract = initialValues.sourceDocument === "Customer Contract";
  const keepsSource = isRental || isContract;
  const isEditing = initialValues.id !== undefined;
  const hasShippableLines = shipmentLines.some(
    (line) => (line.shippedQuantity ?? 0) > 0
  );

  return (
    <ValidatedForm
      id={formId}
      validator={shipmentValidator}
      method="post"
      action={path.to.shipmentDetails(initialValues.id)}
      defaultValues={initialValues}
      className="flex flex-col gap-4 w-full pt-2 pb-4"
    >
      {/* Each Hidden renders a wrapper; keep them out of the flex gap. */}
      <div className="hidden">
        <Hidden name="id" />
        <Hidden name="shipmentId" />
        {!isSalesOrderSource && <Hidden name="customerId" />}
        {isSalesOrderSource && <Hidden name="sourceDocumentId" />}
      </div>
      <div className="grid grid-cols-1 @xl:grid-cols-2 gap-x-8 gap-y-4 w-full">
        <Location
          name="locationId"
          label={t`Location`}
          value={locationId ?? undefined}
          onChange={(newValue) => {
            if (newValue) setLocationId(newValue.value as string);
          }}
          isReadOnly={isPosted}
        />
        <Select
          name="sourceDocument"
          label={t`Source Document`}
          termId="shipment-source-document"
          options={shipmentSourceDocumentType
            .filter((v) => isRental || v !== "Rental Agreement")
            .filter((v) => isContract || v !== "Customer Contract")
            .map((v) => ({
              label: v,
              value: v
            }))}
          onChange={(newValue) => {
            if (newValue) {
              const next = newValue.value as ShipmentSourceDocument;
              setSourceDocument(next);
              onSourceDocumentChange?.(next);
              onCustomerIdChange?.(undefined);
            }
          }}
          isReadOnly={isPosted || keepsSource}
        />
        {isSalesOrderSource ? (
          <Customer
            name="customerId"
            label={t`Customer`}
            isReadOnly={isPosted}
            onChange={(newValue) => {
              onCustomerIdChange?.(
                newValue?.value ? String(newValue.value) : undefined
              );
            }}
          />
        ) : (
          <Combobox
            key={sourceDocument}
            name="sourceDocumentId"
            label={t`Source Document ID`}
            termId="shipment-source-document-id"
            options={sourceDocuments.map((d) => ({
              label: d.name,
              value: d.id
            }))}
            isReadOnly={isPosted || keepsSource}
          />
        )}
        <Input name="trackingNumber" label={t`Tracking Number`} />
        <ShippingMethod name="shippingMethodId" label={t`Shipping Method`} />
        <CustomFormFields table="shipment" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {hasShippableLines && initialValues.id ? (
          <ShippingLabelPrintButton
            sourceDocumentId={initialValues.id}
            locationId={locationId ?? undefined}
            fileRoutes={{
              pdf: path.to.file.shipmentShippingLabelPdf,
              zpl: path.to.file.shipmentShippingLabelZpl
            }}
          />
        ) : null}
        <DefaultDisabledSubmit
          formId={formId}
          isDisabled={
            isEditing
              ? !permissions.has({ "inventory.shipments": "Edit" })
              : !permissions.has({ "inventory.shipments": "Create" })
          }
        >
          <Trans>Save</Trans>
        </DefaultDisabledSubmit>
      </div>
    </ValidatedForm>
  );
};

export default ShipmentForm;
