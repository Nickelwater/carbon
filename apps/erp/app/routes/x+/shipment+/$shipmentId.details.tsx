// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { assertIsPost, error, success } from "@carbon/auth";
import { requirePermissions } from "@carbon/auth/auth.server";
import { flash } from "@carbon/auth/session.server";
import { validationError, validator } from "@carbon/form";
import { getLogger } from "@carbon/logger";
import type { JSONContent } from "@carbon/react";
import { serverFns } from "@carbon/server-functions";
import { getErrorMessage, redirect } from "@carbon/utils";
import { useEffect, useState } from "react";
import type { ActionFunctionArgs } from "react-router";
import { data, useParams } from "react-router";
import { useRouteData } from "~/hooks";
import type { Shipment, ShipmentLine } from "~/modules/inventory";
import {
  getShipment,
  shipmentValidator,
  upsertShipment
} from "~/modules/inventory";
import type { ShipmentSourceDocument } from "~/modules/inventory/types";
import {
  ShipmentForm,
  ShipmentLines,
  ShipmentNotes
} from "~/modules/inventory/ui/Shipments";
import type { Note } from "~/modules/shared";
import { getDatabaseClient } from "~/services/database.server";
import { getCustomFields, setCustomFields } from "~/utils/form";
import { path } from "~/utils/path";

const logger = getLogger("erp", "shipment", "details");

export async function action({ request }: ActionFunctionArgs) {
  assertIsPost(request);
  const { client, companyId, userId } = await requirePermissions(request, {
    update: "inventory"
  });

  const formData = await request.formData();
  const validation = await validator(shipmentValidator).validate(formData);

  if (validation.error) {
    return validationError(validation.error);
  }

  const { id, ...d } = validation.data;
  if (!id) throw new Error("id not found");

  const currentShipment = await getShipment(client, id);
  if (currentShipment.error) {
    return data(
      {},
      await flash(
        request,
        error(currentShipment.error, "Failed to load shipment")
      )
    );
  }

  const shipmentDataHasChanged =
    currentShipment.data.sourceDocument !== d.sourceDocument ||
    currentShipment.data.sourceDocumentId !== d.sourceDocumentId ||
    currentShipment.data.locationId !== d.locationId ||
    (currentShipment.data.customerId ?? "") !== (d.customerId ?? "");

  const sourceChanged =
    currentShipment.data.sourceDocument !== d.sourceDocument ||
    currentShipment.data.sourceDocumentId !== d.sourceDocumentId;
  const isRental =
    currentShipment.data.sourceDocument === "Rental Agreement" ||
    d.sourceDocument === "Rental Agreement";
  if (isRental && sourceChanged) {
    return data(
      {},
      await flash(
        request,
        error(
          null,
          "A rental shipment keeps its rental agreement. Create it from the agreement."
        )
      )
    );
  }

  // Sales-order shipments collect lines from several orders, so a customer
  // or location change must not rebuild them from one source document.
  const shouldRebuildFromSourceDocument =
    shipmentDataHasChanged &&
    !!d.sourceDocumentId &&
    d.sourceDocument !== "Sales Order" &&
    !isRental;

  if (shouldRebuildFromSourceDocument) {
    const sourceDocumentId = d.sourceDocumentId as string;
    switch (d.sourceDocument) {
      case "Sales Return Order": {
        const salesReturnShipment = await serverFns
          .system({
            db: getDatabaseClient(),
            companyId,
            userId
          })
          .invoke("create", {
            type: "shipmentFromSalesReturnOrder",
            locationId: d.locationId,
            salesReturnOrderId: sourceDocumentId,
            shipmentId: id
          });
        if (!salesReturnShipment.data || salesReturnShipment.error) {
          logger.error("Failed to create shipment from source document", {
            error: salesReturnShipment.error
          });
          throw redirect(
            path.to.shipment(id),
            await flash(
              request,
              error(
                salesReturnShipment.error,
                getErrorMessage(
                  salesReturnShipment.error,
                  "Failed to create shipment"
                )
              )
            )
          );
        }
        break;
      }
      case "Purchase Return Order": {
        const purchaseReturnShipment = await serverFns
          .system({
            db: getDatabaseClient(),
            companyId,
            userId
          })
          .invoke("create", {
            type: "shipmentFromPurchaseReturnOrder",
            locationId: d.locationId,
            purchaseReturnOrderId: sourceDocumentId,
            shipmentId: id
          });
        if (!purchaseReturnShipment.data || purchaseReturnShipment.error) {
          logger.error("Failed to create shipment from source document", {
            error: purchaseReturnShipment.error
          });
          throw redirect(
            path.to.shipment(id),
            await flash(
              request,
              error(
                purchaseReturnShipment.error,
                getErrorMessage(
                  purchaseReturnShipment.error,
                  "Failed to create shipment"
                )
              )
            )
          );
        }
        break;
      }
      case "Purchase Order":
        const purchaseOrderShipment = await serverFns
          .system({
            db: getDatabaseClient(),
            companyId,
            userId
          })
          .invoke("create", {
            type: "shipmentFromPurchaseOrder",
            locationId: d.locationId as string,
            purchaseOrderId: sourceDocumentId,
            shipmentId: id
          });
        if (!purchaseOrderShipment.data || purchaseOrderShipment.error) {
          logger.error("Failed to create shipment from source document", {
            error: purchaseOrderShipment.error
          });
          throw redirect(
            path.to.shipment(id),
            await flash(
              request,
              error(
                purchaseOrderShipment.error,
                getErrorMessage(
                  purchaseOrderShipment.error,
                  "Failed to create shipment"
                )
              )
            )
          );
        }
        break;
      case "Outbound Transfer":
        const warehouseTransferShipment = await serverFns
          .system({
            db: getDatabaseClient(),
            companyId,
            userId
          })
          .invoke("create", {
            type: "shipmentFromWarehouseTransfer",
            warehouseTransferId: sourceDocumentId,
            shipmentId: id
          });
        if (
          !warehouseTransferShipment.data ||
          warehouseTransferShipment.error
        ) {
          logger.error("Failed to create shipment from source document", {
            error: warehouseTransferShipment.error
          });
          throw redirect(
            path.to.shipment(id),
            await flash(
              request,
              error(
                warehouseTransferShipment.error,
                getErrorMessage(
                  warehouseTransferShipment.error,
                  "Failed to create shipment"
                )
              )
            )
          );
        }
        break;
      default:
        if (d.sourceDocument)
          throw new Error(`Unsupported source document: ${d.sourceDocument}`);
    }
  } else {
    const updateShipment = await upsertShipment(client, {
      id,
      ...d,
      updatedBy: userId,
      customFields: setCustomFields(formData)
    });

    if (updateShipment.error) {
      return data(
        {},
        await flash(
          request,
          error(updateShipment.error, "Failed to update shipment")
        )
      );
    }
  }

  throw redirect(
    path.to.shipment(id),
    await flash(request, success("Updated shipment"))
  );
}

export default function ShipmentDetailsRoute() {
  const { shipmentId } = useParams();
  if (!shipmentId) throw new Error("Could not find shipmentId");

  const routeData = useRouteData<{
    shipment: Shipment;
    shipmentLines: ShipmentLine[];
    notes: Note[];
  }>(path.to.shipment(shipmentId));

  if (!routeData?.shipment)
    throw new Error("Could not find shipment in routeData");

  const [selectedCustomerId, setSelectedCustomerId] = useState<
    string | undefined
  >(routeData.shipment.customerId ?? undefined);
  const [selectedSourceDocument, setSelectedSourceDocument] =
    useState<ShipmentSourceDocument>(
      (routeData.shipment.sourceDocument ??
        "Sales Order") as ShipmentSourceDocument
    );

  useEffect(() => {
    setSelectedCustomerId(routeData.shipment.customerId ?? undefined);
  }, [routeData.shipment.customerId]);

  useEffect(() => {
    setSelectedSourceDocument(
      (routeData.shipment.sourceDocument ??
        "Sales Order") as ShipmentSourceDocument
    );
  }, [routeData.shipment.sourceDocument]);

  const initialValues = {
    ...routeData.shipment,
    shipmentId: routeData.shipment.shipmentId ?? undefined,
    trackingNumber: routeData.shipment.trackingNumber ?? undefined,
    shippingMethodId: routeData.shipment.shippingMethodId ?? undefined,
    sourceDocument: (routeData.shipment.sourceDocument ?? "Sales Order") as
      | "Sales Order"
      | "Purchase Order"
      | "Outbound Transfer"
      | "Rental Agreement",
    sourceDocumentId: routeData.shipment.sourceDocumentId ?? undefined,
    sourceDocumentReadableId:
      routeData.shipment.sourceDocumentReadableId ?? undefined,
    locationId: routeData.shipment.locationId ?? undefined,
    customerId: routeData.shipment.customerId ?? undefined,
    ...getCustomFields(routeData.shipment.customFields)
  };

  return (
    <>
      <ShipmentForm
        key={`${initialValues.customerId ?? ""}-${initialValues.sourceDocumentId ?? ""}`}
        initialValues={initialValues}
        status={routeData.shipment.status}
        shipmentLines={routeData.shipmentLines}
        onCustomerIdChange={setSelectedCustomerId}
        onSourceDocumentChange={setSelectedSourceDocument}
      />

      <ShipmentLines
        selectedCustomerId={selectedCustomerId}
        sourceDocument={selectedSourceDocument}
      />

      <ShipmentNotes
        key={`notes-${initialValues.id}`}
        id={shipmentId}
        internalNotes={routeData.shipment.internalNotes as JSONContent}
        externalNotes={routeData.shipment.externalNotes as JSONContent}
      />
    </>
  );
}
