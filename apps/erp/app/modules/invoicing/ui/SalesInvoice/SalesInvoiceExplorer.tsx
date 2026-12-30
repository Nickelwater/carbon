// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuIcon,
  DropdownMenuItem,
  DropdownMenuTrigger,
  HStack,
  IconButton,
  MENU_ITEM_SHORTCUTS,
  PrefetchLink,
  useDisclosure,
  VStack
} from "@carbon/react";
import { distinctItemText, getItemReadableId } from "@carbon/utils/items";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import {
  LuCirclePlus,
  LuEllipsisVertical,
  LuKeyRound,
  LuSettings2,
  LuTrash
} from "react-icons/lu";
import { Link, useParams } from "react-router";
import { Empty, ItemThumbnail, MethodItemTypeIcon } from "~/components";
import type { DragHandleBindings } from "~/components/LineReorder";
import {
  ReorderableLineList,
  ReorderableRow,
  ReorderEditBar,
  useLineOrderEditMode
} from "~/components/LineReorder";
import {
  useOptimisticLocation,
  usePermissions,
  useRouteData,
  useUser
} from "~/hooks";
import { getLinkToItemDetails } from "~/modules/items/ui/Item/ItemForm";
import type { Supplier } from "~/modules/purchasing/types";
import { itemType } from "~/modules/shared/shared.models";
import type { ItemType } from "~/modules/shared/types";
import { EXPLORER_SHORTCUTS } from "~/shortcuts";
import { useItems } from "~/stores";
import { path } from "~/utils/path";
import {
  isItemlessServiceLine,
  isSalesInvoiceLocked
} from "../../invoicing.models";
import type { SalesInvoiceLineDisplayDetails } from "../../invoicing.service";
import type { SalesInvoice, SalesInvoiceLine } from "../../types";
import DeleteSalesInvoiceLine from "./DeleteSalesInvoiceLine";
import SalesInvoiceLineForm from "./SalesInvoiceLineForm";
import { useRentalLineTypeLabel } from "./useRentalLineTypeLabel";
import { useSalesInvoiceLineName } from "./useSalesInvoiceLineName";

export default function SalesInvoiceExplorer() {
  const { t } = useLingui();
  const { defaults } = useUser();
  const { invoiceId } = useParams();
  if (!invoiceId) throw new Error("Could not find invoiceId");
  const salesInvoiceData = useRouteData<{
    salesInvoice: SalesInvoice;
    salesInvoiceLines: SalesInvoiceLine[];
    invoiceLineDisplayDetails: Record<string, SalesInvoiceLineDisplayDetails>;
    supplier: Supplier;
    resolvedTax: { taxCodeId: string | null; taxPercent: number } | null;
  }>(path.to.salesInvoice(invoiceId));
  const permissions = usePermissions();

  const salesInvoiceLineInitialValues = {
    invoiceId: invoiceId,
    // "Item" is the picker's generic mode, not a member of the line-type
    // enum; posting it failed validation with "Type is required".
    invoiceLineType: "Part" as ItemType,
    quantity: 1,
    locationId:
      salesInvoiceData?.salesInvoice?.locationId ?? defaults.locationId ?? "",
    unitOfMeasureCode: "",
    taxPercent: salesInvoiceData?.resolvedTax?.taxPercent ?? 0,
    taxCodeId: salesInvoiceData?.resolvedTax?.taxCodeId ?? undefined,
    unitPrice: 0,
    discountPercent: 0,
    shippingCost: 0,
    addOnCost: 0,
    nonTaxableAddOnCost: 0,
    taxAmount: 0,
    exchangeRate: salesInvoiceData?.salesInvoice?.exchangeRate ?? 1
  };

  const newSalesInvoiceLineDisclosure = useDisclosure();
  const deleteLineDisclosure = useDisclosure();
  const [deleteLine, setDeleteLine] = useState<SalesInvoiceLine | null>(null);
  const isLocked = isSalesInvoiceLocked(salesInvoiceData?.salesInvoice?.status);
  const isDisabled = isLocked
    ? true
    : salesInvoiceData?.salesInvoice?.status !== "Draft";

  const onDeleteLine = (line: SalesInvoiceLine) => {
    setDeleteLine(line);
    deleteLineDisclosure.onOpen();
  };

  const onDeleteCancel = () => {
    deleteLineDisclosure.onClose();
  };

  const lines = salesInvoiceData?.salesInvoiceLines ?? [];
  const lineDisplayDetails = salesInvoiceData?.invoiceLineDisplayDetails ?? {};
  const canReorder =
    !isDisabled &&
    permissions.has({ "invoicing.salesInvoices": "Edit" }) &&
    lines.length > 1;

  const editMode = useLineOrderEditMode<SalesInvoiceLine>({
    actionPath: path.to.salesInvoiceLineOrder(invoiceId),
    lines
  });

  return (
    <>
      <VStack className="w-full h-[calc(100dvh-var(--topbar-height)-var(--header-height)-var(--content-inset))] justify-between">
        <VStack
          className="flex-1 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-accent"
          spacing={0}
        >
          {lines.length > 0 ? (
            editMode.isEditing ? (
              <ReorderableLineList<SalesInvoiceLine>
                lines={editMode.draft}
                activeLine={editMode.activeLine}
                onDragStart={editMode.handleDragStart}
                onDragEnd={editMode.handleDragEnd}
                renderRow={(line, dragHandle) => (
                  <SalesInvoiceLineBody
                    line={line}
                    details={lineDisplayDetails[line.id!]}
                    dragHandle={dragHandle}
                  />
                )}
                renderOverlay={(line) => (
                  <SalesInvoiceLineBody
                    line={line}
                    details={lineDisplayDetails[line.id!]}
                    isOverlay
                  />
                )}
              />
            ) : (
              lines.map((line) => (
                <SalesInvoiceLineItem
                  key={line.id}
                  isDisabled={isDisabled}
                  line={line}
                  details={lineDisplayDetails[line.id!]}
                  onDelete={onDeleteLine}
                />
              ))
            )
          ) : (
            <Empty>
              {permissions.has({ "invoicing.salesInvoices": "Edit" }) && (
                <Button
                  isDisabled={isDisabled}
                  leftIcon={<LuCirclePlus />}
                  variant="secondary"
                  onClick={newSalesInvoiceLineDisclosure.onOpen}
                >
                  <Trans>Add Line Item</Trans>
                </Button>
              )}
            </Empty>
          )}
        </VStack>
        <div className="w-full flex border-t border-border p-4 gap-2">
          {editMode.isEditing ? (
            <ReorderEditBar
              isSaving={editMode.isSaving}
              isDirty={editMode.isDirty}
              onSave={editMode.save}
              onCancel={editMode.cancelEditMode}
            />
          ) : (
            <>
              <Button
                className="flex-1"
                shortcut={EXPLORER_SHORTCUTS.addLine}
                isDisabled={
                  isDisabled ||
                  !permissions.has({ "invoicing.salesInvoices": "Edit" })
                }
                leftIcon={<LuCirclePlus />}
                variant="secondary"
                onClick={newSalesInvoiceLineDisclosure.onOpen}
              >
                <Trans>Add Line Item</Trans>
              </Button>
              {canReorder && lines.length > 0 && (
                <IconButton
                  aria-label={t`Reorder lines`}
                  icon={<LuSettings2 />}
                  variant="ghost"
                  className="text-muted-foreground"
                  onClick={editMode.enterEditMode}
                />
              )}
            </>
          )}
        </div>
      </VStack>
      {newSalesInvoiceLineDisclosure.openCount > 0 && (
        <SalesInvoiceLineForm
          key={newSalesInvoiceLineDisclosure.openCount}
          open={newSalesInvoiceLineDisclosure.isOpen}
          initialValues={salesInvoiceLineInitialValues}
          type="modal"
          onClose={newSalesInvoiceLineDisclosure.onClose}
        />
      )}
      {deleteLine && (
        <DeleteSalesInvoiceLine
          isOpen={deleteLineDisclosure.isOpen}
          line={deleteLine}
          onCancel={onDeleteCancel}
        />
      )}
    </>
  );
}

function SalesInvoiceLineDetails({
  line,
  details
}: {
  line: SalesInvoiceLine;
  details?: SalesInvoiceLineDisplayDetails;
}) {
  const { t } = useLingui();
  const [items] = useItems();
  const rentalLineTypeLabel = useRentalLineTypeLabel();
  const isFixedAsset = line.invoiceLineType === "Fixed Asset";
  const isRental = line.invoiceLineType === "Rental";
  const isItemless = isItemlessServiceLine(line);
  const readableId = getItemReadableId(items, line.itemId) ?? "";

  const internalPartNumber = isRental
    ? rentalLineTypeLabel(line.rentalLineType)
    : isFixedAsset
      ? (line as { assetReadableId?: string | null }).assetReadableId ||
        t`Fixed Asset`
      : isItemless
        ? line.description || t`Service`
        : readableId;

  const description = isFixedAsset
    ? (line as { assetName?: string | null }).assetName || line.description
    : isItemless
      ? undefined
      : distinctItemText(readableId, line.description);

  return (
    <VStack spacing={0} className="min-w-0">
      <span className="font-semibold line-clamp-1">{internalPartNumber}</span>
      {details?.customerPartNumber && (
        <span className="text-muted-foreground text-xs truncate line-clamp-1">
          {details.customerPartNumber}
        </span>
      )}
      {description && (
        <span className="text-muted-foreground text-xs truncate line-clamp-1">
          {description}
        </span>
      )}
      {details?.customerPo && (
        <span className="text-muted-foreground text-xs truncate line-clamp-1">
          PO: {details.customerPo}
        </span>
      )}
    </VStack>
  );
}

function SalesInvoiceLineBody({
  line,
  details,
  dragHandle,
  isOverlay
}: {
  line: SalesInvoiceLine;
  details?: SalesInvoiceLineDisplayDetails;
  dragHandle?: DragHandleBindings;
  isOverlay?: boolean;
}) {
  return (
    <ReorderableRow dragHandle={dragHandle} isOverlay={isOverlay}>
      <HStack spacing={2} className="flex-grow min-w-0 p-2 pr-10">
        <ItemThumbnail thumbnailPath={line.thumbnailPath} type="Part" />
        <SalesInvoiceLineDetails line={line} details={details} />
      </HStack>
    </ReorderableRow>
  );
}

type SalesInvoiceLineItemProps = {
  line: SalesInvoiceLine;
  details?: SalesInvoiceLineDisplayDetails;
  isDisabled: boolean;
  onDelete: (line: SalesInvoiceLine) => void;
};

function SalesInvoiceLineItem({
  line,
  details,
  isDisabled,
  onDelete
}: SalesInvoiceLineItemProps) {
  const { t } = useLingui();
  const { invoiceId } = useParams();
  if (!invoiceId) throw new Error("Could not find invoiceId");
  const permissions = usePermissions();
  const location = useOptimisticLocation();
  const getLineName = useSalesInvoiceLineName();
  const isRental = line.invoiceLineType === "Rental";

  const isSelected =
    location.pathname === path.to.salesInvoiceLine(invoiceId, line.id!);

  const lineName = getLineName(line) ?? "";
  return (
    <VStack spacing={0} className="border-b">
      <HStack
        className={cn(
          "group w-full p-2 items-center hover:bg-accent/30 cursor-pointer relative",
          isSelected && "bg-accent/60 hover:bg-accent/50"
        )}
      >
        {/* The link is stretched over the row; the menu sits beside it, not
            inside it, so neither is nested in the other. */}
        <PrefetchLink
          to={path.to.salesInvoiceLine(invoiceId, line.id!)}
          className="flex min-w-0 flex-grow outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          <HStack spacing={2} className="flex-grow min-w-0 pr-10">
            {isRental ? (
              <div className="bg-muted rounded-lg flex items-center justify-center flex-shrink-0 w-10 h-10 p-1.5">
                <LuKeyRound className="w-5 h-5 text-muted-foreground" />
              </div>
            ) : (
              <ItemThumbnail thumbnailPath={line.thumbnailPath} type="Part" />
            )}
            <SalesInvoiceLineDetails line={line} details={details} />
          </HStack>
        </PrefetchLink>
        <div className="absolute right-2 z-10">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                aria-label={t`More actions for ${lineName}`}
                className="md:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 group-active:opacity-100 data-[state=open]:opacity-100"
                icon={<LuEllipsisVertical />}
                variant="solid"
                onClick={(e) => e.stopPropagation()}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                shortcut={MENU_ITEM_SHORTCUTS.delete}
                destructive
                disabled={
                  isDisabled ||
                  !permissions.has({ "invoicing.salesInvoices": "Edit" })
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(line);
                }}
              >
                <DropdownMenuIcon icon={<LuTrash />} />
                <Trans>Delete Line</Trans>
              </DropdownMenuItem>
              {/* @ts-expect-error */}
              {itemType.includes(line.invoiceLineType ?? "") && line.itemId && (
                <DropdownMenuItem
                  shortcut={MENU_ITEM_SHORTCUTS.view}
                  asChild
                  onClick={(e) => e.stopPropagation()}
                >
                  <Link
                    to={getLinkToItemDetails(
                      line.invoiceLineType as ItemType,
                      line.itemId!
                    )}
                  >
                    <DropdownMenuIcon
                      icon={<MethodItemTypeIcon type={"Part"} />}
                    />
                    <Trans>View Item Master</Trans>
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </HStack>
    </VStack>
  );
}
