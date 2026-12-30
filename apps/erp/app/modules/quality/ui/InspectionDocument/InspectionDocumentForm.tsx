// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { useControlField, ValidatedForm } from "@carbon/form";
import {
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  Label,
  VStack
} from "@carbon/react";
import { getTestId } from "@carbon/testing";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useMemo } from "react";
import { useFetcher } from "react-router";
import { Hidden, Input, Item, Select, Submit } from "~/components/Form";
import { inspectionDocumentValidator } from "~/modules/quality/quality.models";
import { path } from "~/utils/path";

/** Radix Select forbids an empty option value. */
const NO_PART_FILE = "__none__";

type PartFileOption = {
  name: string;
  size: number | null;
  createdAt: string | null;
};

type InspectionDocumentFormProps = {
  initialValues: {
    id?: string;
    name?: string;
    partId: string;
  };
  open?: boolean;
  onClose: () => void;
};

function PartFileField() {
  const { t } = useLingui();
  const [partId] = useControlField<string>("partId");
  const [partFileName, setPartFileName] = useControlField<string | undefined>(
    "partFileName"
  );
  const filesFetcher = useFetcher<{ files: PartFileOption[] }>();

  useEffect(() => {
    setPartFileName(NO_PART_FILE);
    if (!partId?.trim()) return;
    filesFetcher.load(path.to.inspectionPartFiles(partId));
    // The fetcher identity changes after load; partId is the input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partId, setPartFileName]);

  const files = filesFetcher.data?.files ?? [];
  const isLoadingFiles =
    Boolean(partId?.trim()) && filesFetcher.state !== "idle";
  const hasPartFileSelected =
    Boolean(partFileName) && partFileName !== NO_PART_FILE;
  const fileOptions = useMemo(
    () => [
      { value: NO_PART_FILE, label: t`None` },
      ...files.map((file) => ({ value: file.name, label: file.name }))
    ],
    [files, t]
  );

  if (!partId?.trim()) return null;

  return (
    <div className="flex flex-col gap-2 w-full">
      <Label>
        <Trans>Part file</Trans>
      </Label>
      {isLoadingFiles && files.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <Trans>Loading files for this part…</Trans>
        </p>
      ) : files.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <Trans>
            No PDF files found in this part's Files section. Upload a PDF on the
            part first, or create the plan and upload one later.
          </Trans>
        </p>
      ) : (
        <>
          <Select
            name="partFileName"
            options={fileOptions}
            isLoading={isLoadingFiles}
            onChange={(option) =>
              setPartFileName(option?.value ?? NO_PART_FILE)
            }
          />
          {hasPartFileSelected && (
            <p className="text-xs text-muted-foreground">
              <Trans>
                The selected PDF from the part's Files section will be attached
                to this inspection plan.
              </Trans>
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function InspectionDocumentForm({
  initialValues,
  open = true,
  onClose
}: InspectionDocumentFormProps) {
  const { t } = useLingui();
  const isEditing = Boolean(initialValues.id);

  return (
    <Drawer open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DrawerContent>
        <ValidatedForm
          data-testid={getTestId("form", "inspectionPlan")}
          validator={inspectionDocumentValidator}
          method="post"
          action={
            isEditing
              ? path.to.inspectionDocument(initialValues.id!)
              : path.to.newInspectionDocument
          }
          defaultValues={{
            ...initialValues,
            partFileName: NO_PART_FILE
          }}
          className="flex flex-col h-full"
        >
          <DrawerHeader>
            <DrawerTitle>
              {isEditing ? t`Edit Inspection Plan` : t`New Inspection Plan`}
            </DrawerTitle>
          </DrawerHeader>
          <DrawerBody>
            <VStack spacing={4}>
              {isEditing && <Hidden name="id" />}
              <Item name="partId" type="Part" />
              <Input
                name="name"
                label={t`Inspection Name`}
                termId="inspection-document-name"
                placeholder={t`e.g. R1234 Receipt`}
              />
              {!isEditing && <PartFileField />}
            </VStack>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="ghost" onClick={onClose}>
              {t`Cancel`}
            </Button>
            <Submit>{isEditing ? t`Save` : t`Create`}</Submit>
          </DrawerFooter>
        </ValidatedForm>
      </DrawerContent>
    </Drawer>
  );
}
