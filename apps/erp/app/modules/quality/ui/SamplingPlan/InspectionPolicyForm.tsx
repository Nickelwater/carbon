import { ValidatedForm } from "@carbon/form";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  HStack,
  Label,
  LabelWithHelp,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  VStack
} from "@carbon/react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  Boolean as BooleanField,
  Hidden,
  Number as NumberInput,
  Select,
  Submit
} from "~/components/Form";
import { usePermissions } from "~/hooks";
import { itemInspectionPolicyValidator } from "~/modules/quality/quality.models";
import {
  type InspectionLevel,
  type InspectionSeverity,
  resolveSamplingPlan,
  type SamplingPlanType,
  type SamplingStandard,
  standardAqlValues
} from "~/modules/quality/quality.utils";
import { path } from "~/utils/path";

type InspectionDocumentOption = {
  id: string;
  drawingNumber: string | null;
  fileName: string | null;
  version?: number;
};

export type ItemInspectionPolicyRow = {
  inspectionType: "Inbound" | "Lot" | "InProcess";
  required: boolean;
  type: SamplingPlanType;
  sampleSize?: number | null;
  percentage?: number | string | null;
  aql?: number | string | null;
  inspectionLevel?: InspectionLevel | null;
  severity?: InspectionSeverity | null;
  inspectionDocumentId?: string | null;
};

type InspectionPolicyFormProps = {
  action: string;
  itemId: string;
  standard: SamplingStandard;
  documentsForPart?: InspectionDocumentOption[];
  policies: ItemInspectionPolicyRow[];
};

type SavableInspectionType = "Inbound" | "Lot";

function useSamplingPlanOptions() {
  const { t } = useLingui();
  const typeOptions: { value: SamplingPlanType; label: string }[] = [
    { value: "All", label: t`Inspect All` },
    { value: "First", label: t`Inspect First N` },
    { value: "Percentage", label: t`Percentage` },
    { value: "AQL", label: t`AQL (Z1.4 / ISO 2859-1)` }
  ];

  const inspectionLevelOptions: { value: InspectionLevel; label: string }[] = [
    { value: "S1", label: t`S-1 (coarsest special)` },
    { value: "S2", label: t`S-2` },
    { value: "S3", label: t`S-3` },
    { value: "S4", label: t`S-4 (finest special)` },
    { value: "I", label: t`I (reduced)` },
    { value: "II", label: t`II (normal default)` },
    { value: "III", label: t`III (tightened)` }
  ];

  const severityOptions: { value: InspectionSeverity; label: string }[] = [
    { value: "Normal", label: t`Normal` },
    { value: "Tightened", label: t`Tightened` },
    { value: "Reduced", label: t`Reduced` }
  ];

  return { typeOptions, inspectionLevelOptions, severityOptions };
}

function normalizeAql(v: number | string | null | undefined): string | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(v);
  if (Number.isNaN(n)) return null;
  return String(n);
}

function toNumberOrUndefined(
  v: number | string | null | undefined
): number | undefined {
  if (v == null || v === "") return undefined;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isNaN(n) ? undefined : n;
}

const aqlOptions = standardAqlValues.map((v) => ({
  value: String(v),
  label: v.toString()
}));

const SAMPLE_LOT_SIZES = [10, 50, 100, 500, 1000];

const NO_INSPECTION_DOCUMENT = "__none__";

function toInspectionDocumentSelectValue(
  id: string | null | undefined
): string {
  return id?.trim() ? id : NO_INSPECTION_DOCUMENT;
}

function hasInspectionDocumentSelected(id: string): boolean {
  return id !== "" && id !== NO_INSPECTION_DOCUMENT;
}

type PolicyTabFormProps = {
  action: string;
  itemId: string;
  standard: SamplingStandard;
  inspectionType: SavableInspectionType;
  documentsForPart: InspectionDocumentOption[];
  initial?: ItemInspectionPolicyRow | null;
};

function PolicyTabForm({
  action,
  itemId,
  standard,
  inspectionType,
  documentsForPart,
  initial
}: PolicyTabFormProps) {
  const { t } = useLingui();
  const permissions = usePermissions();
  const canUpdate = permissions.has({ "quality.inspectionPlans": "Edit" });
  const { typeOptions, inspectionLevelOptions, severityOptions } =
    useSamplingPlanOptions();

  const initialRequired = initial?.required ?? false;
  const initialType = initial?.type ?? "All";
  const initialSampleSize = initial?.sampleSize ?? null;
  const initialPercentage = toNumberOrUndefined(initial?.percentage) ?? null;
  const initialAqlString = normalizeAql(initial?.aql);
  const initialAqlNumber = toNumberOrUndefined(initial?.aql) ?? 1.0;
  const initialLevel: InspectionLevel = initial?.inspectionLevel ?? "II";
  const initialSeverity: InspectionSeverity = initial?.severity ?? "Normal";
  const initialInspectionDocumentId = toInspectionDocumentSelectValue(
    initial?.inspectionDocumentId
  );

  const [type, setType] = useState<SamplingPlanType>(initialType);
  const [sampleSize, setSampleSize] = useState<number>(initialSampleSize ?? 1);
  const [percentage, setPercentage] = useState<number>(initialPercentage ?? 10);
  const [aql, setAql] = useState<number>(initialAqlNumber);
  const [inspectionLevel, setInspectionLevel] =
    useState<InspectionLevel>(initialLevel);
  const [severity, setSeverity] = useState<InspectionSeverity>(initialSeverity);
  const [inspectionDocumentId, setInspectionDocumentId] = useState(
    initialInspectionDocumentId
  );

  const documentOptions = [
    { value: NO_INSPECTION_DOCUMENT, label: "None" },
    ...documentsForPart.map((doc) => ({
      value: doc.id,
      label:
        [
          doc.drawingNumber,
          doc.fileName,
          doc.version != null ? `v${doc.version}` : null
        ]
          .filter(Boolean)
          .join(" — ") || doc.id
    }))
  ];

  useEffect(() => {
    setType(initialType);
    setSampleSize(initialSampleSize ?? 1);
    setPercentage(initialPercentage ?? 10);
    setAql(initialAqlNumber);
    setInspectionLevel(initialLevel);
    setSeverity(initialSeverity);
    setInspectionDocumentId(initialInspectionDocumentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    initialType,
    initialSampleSize,
    initialPercentage,
    initialAqlNumber,
    initialLevel,
    initialSeverity,
    initialInspectionDocumentId
  ]);

  const planForPreview = {
    type,
    sampleSize,
    percentage,
    aql,
    inspectionLevel,
    severity
  };

  const formKey = [
    inspectionType,
    initialRequired,
    initialType,
    initialSampleSize ?? "",
    initialPercentage ?? "",
    initialAqlString ?? "",
    initialLevel,
    initialSeverity,
    initialInspectionDocumentId
  ].join("|");

  return (
    <ValidatedForm
      key={formKey}
      method="post"
      action={action}
      validator={itemInspectionPolicyValidator}
      defaultValues={{
        itemId,
        inspectionType,
        required: initialRequired,
        type: initialType,
        sampleSize: initialSampleSize ?? undefined,
        percentage: initialPercentage ?? undefined,
        aql: (initialAqlString ?? "1") as any,
        inspectionLevel: initialLevel,
        severity: initialSeverity,
        inspectionDocumentId: initialInspectionDocumentId
      }}
    >
      <Hidden name="itemId" />
      <Hidden name="inspectionType" value={inspectionType} />
      <CardContent>
        <VStack spacing={4} className="w-full">
          <BooleanField name="required" label={t`Required`} variant="small" />

          <div className="flex flex-col gap-2 w-full">
            <Label>
              <LabelWithHelp termId="sampling-plan-type">
                <Trans>Plan Type</Trans>
              </LabelWithHelp>
            </Label>
            <Select
              name="type"
              options={typeOptions}
              onChange={(v) => v && setType(v.value as SamplingPlanType)}
            />
          </div>

          {type === "First" && (
            <div className="flex flex-col gap-2 w-full">
              <Label>
                <LabelWithHelp termId="sampling-plan-sample-size">
                  <Trans>Sample Size</Trans>
                </LabelWithHelp>
              </Label>
              <NumberInput
                name="sampleSize"
                minValue={1}
                onChange={(n) => typeof n === "number" && setSampleSize(n)}
              />
            </div>
          )}

          {type === "Percentage" && (
            <div className="flex flex-col gap-2 w-full">
              <Label>
                <LabelWithHelp termId="sampling-plan-percentage">
                  <Trans>Percentage of Lot</Trans>
                </LabelWithHelp>
              </Label>
              <NumberInput
                name="percentage"
                minValue={1}
                maxValue={100}
                onChange={(n) => typeof n === "number" && setPercentage(n)}
              />
            </div>
          )}

          {type === "AQL" && (
            <div className="grid grid-cols-3 gap-4 w-full">
              <div className="flex flex-col gap-2">
                <Label>
                  <LabelWithHelp termId="sampling-plan-aql">
                    <Trans>AQL</Trans>
                  </LabelWithHelp>
                </Label>
                <Select
                  name="aql"
                  options={aqlOptions}
                  onChange={(v) => v && setAql(parseFloat(v.value))}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label>
                  <LabelWithHelp termId="sampling-plan-inspection-level">
                    <Trans>Inspection Level</Trans>
                  </LabelWithHelp>
                </Label>
                <Select
                  name="inspectionLevel"
                  options={inspectionLevelOptions}
                  onChange={(v) =>
                    v && setInspectionLevel(v.value as InspectionLevel)
                  }
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label>
                  <LabelWithHelp termId="sampling-plan-severity">
                    <Trans>Severity</Trans>
                  </LabelWithHelp>
                </Label>
                <Select
                  name="severity"
                  options={severityOptions}
                  onChange={(v) =>
                    v && setSeverity(v.value as InspectionSeverity)
                  }
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2 w-full border rounded-md p-4">
            <Label>
              <Trans>Inspection Document</Trans>
            </Label>
            {documentsForPart.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                <Trans>
                  No inspection documents exist for this part.{" "}
                  <Link to={path.to.inspectionDocuments} className="underline">
                    Create one
                  </Link>{" "}
                  in Quality → Inspection Documents.
                </Trans>
              </p>
            ) : (
              <Select
                name="inspectionDocumentId"
                options={documentOptions}
                onChange={(v) =>
                  setInspectionDocumentId(v?.value ?? NO_INSPECTION_DOCUMENT)
                }
              />
            )}
            {hasInspectionDocumentSelected(inspectionDocumentId) && (
              <p className="text-xs text-muted-foreground">
                <Trans>
                  Characteristics from this document will be used when
                  inspecting lots of this part.
                </Trans>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 w-full border rounded-md p-4">
            <HStack className="justify-between">
              <span className="text-sm font-medium">
                <Trans>Preview</Trans>
              </span>
              <span className="text-xs text-muted-foreground">
                {standard === "ANSI_Z1_4" ? "ANSI/ASQ Z1.4" : "ISO 2859-1"}
              </span>
            </HStack>
            <table className="text-sm w-full">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="text-left font-medium py-1">
                    <Trans>Lot</Trans>
                  </th>
                  <th className="text-left font-medium py-1">
                    <Trans>Sample</Trans>
                  </th>
                  <th className="text-left font-medium py-1">Ac</th>
                  <th className="text-left font-medium py-1">Re</th>
                  <th className="text-left font-medium py-1">
                    <Trans>Letter</Trans>
                  </th>
                </tr>
              </thead>
              <tbody>
                {SAMPLE_LOT_SIZES.map((n) => {
                  const res = resolveSamplingPlan(planForPreview, n, standard);
                  return (
                    <tr key={n}>
                      <td className="py-1">{n}</td>
                      <td className="py-1">{res.sampleSize}</td>
                      <td className="py-1">{res.acceptance}</td>
                      <td className="py-1">{res.rejection}</td>
                      <td className="py-1">{res.codeLetter ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </VStack>
      </CardContent>
      <CardFooter>
        <Submit isDisabled={!canUpdate}>
          <Trans>Save</Trans>
        </Submit>
      </CardFooter>
    </ValidatedForm>
  );
}

export default function InspectionPolicyForm({
  action,
  itemId,
  standard,
  documentsForPart = [],
  policies
}: InspectionPolicyFormProps) {
  const inboundPolicy =
    policies.find((policy) => policy.inspectionType === "Inbound") ?? null;
  const lotPolicy =
    policies.find((policy) => policy.inspectionType === "Lot") ?? null;

  return (
    <Card>
      <Tabs defaultValue="Inbound">
        <CardHeader>
          <CardTitle>
            <Trans>Inspection Policy</Trans>
          </CardTitle>
          <CardDescription>
            <Trans>
              Configure whether inspection is required and how samples are drawn
              for each inspection type.
            </Trans>
          </CardDescription>
          <TabsList className="mt-4">
            <TabsTrigger value="Inbound">
              <Trans>Inbound</Trans>
            </TabsTrigger>
            <TabsTrigger value="Lot">
              <Trans>Lot</Trans>
            </TabsTrigger>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <TabsTrigger value="InProcess" disabled>
                    <Trans>In-Process</Trans>
                  </TabsTrigger>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                <Trans>Coming soon</Trans>
              </TooltipContent>
            </Tooltip>
          </TabsList>
        </CardHeader>
        <TabsContent value="Inbound">
          <PolicyTabForm
            action={action}
            itemId={itemId}
            standard={standard}
            inspectionType="Inbound"
            documentsForPart={documentsForPart}
            initial={inboundPolicy}
          />
        </TabsContent>
        <TabsContent value="Lot">
          <PolicyTabForm
            action={action}
            itemId={itemId}
            standard={standard}
            inspectionType="Lot"
            documentsForPart={documentsForPart}
            initial={lotPolicy}
          />
        </TabsContent>
      </Tabs>
    </Card>
  );
}
