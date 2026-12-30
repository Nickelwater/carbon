import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  BarProgress,
  Button,
  Checkbox,
  cn,
  HStack,
  Label,
  Modal,
  ModalBody,
  ModalContent,
  ModalDrawer,
  ModalDrawerBody,
  ModalDrawerContent,
  ModalDrawerFooter,
  ModalDrawerHeader,
  ModalDrawerProvider,
  ModalDrawerTitle,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  ModalTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useDisclosure,
  VStack
} from "@carbon/react";
import { Trans, useLingui } from "@lingui/react/macro";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  LuChevronDown,
  LuChevronRight,
  LuCircleCheck,
  LuCircleX,
  LuScan,
  LuShieldAlert,
  LuTriangleAlert
} from "react-icons/lu";
import { Link, useFetcher, useNavigate } from "react-router";
import { EmployeeAvatar } from "~/components";
import { Confirm } from "~/components/Modals";
import { usePermissions } from "~/hooks";
import type {
  InboundInspectionRow,
  InboundInspectionSample,
  InboundInspectionSampleMeasurementRow,
  InspectionDocument,
  InspectionPlanRow,
  InspectionTrackedEntity,
  IssueTypeListItem
} from "~/modules/quality/types";

export type InProcessDependencyRow = {
  id: string;
  status: string;
  required: boolean;
  prerequisite?: {
    id: string;
    inspectionId: string;
    status: string;
  } | null;
};

import { getReadableIdWithRevision } from "@carbon/utils/items";
import { useItems } from "~/stores/items";
import { path } from "~/utils/path";
import {
  batchSamplesRemaining,
  isBatchInspectionLot
} from "../../inspectionLot.utils";
import ScanInspectionSample from "../Inspections/ScanInspectionSample";

export type InboundInspectionLotViewProps = {
  inspection: InboundInspectionRow;
  inspectionDocumentId?: string | null;
  inspectionPlan?: InspectionPlanRow[];
  linkedDocument?: InspectionDocument | null;
  sampleMeasurements?: Record<string, InboundInspectionSampleMeasurementRow[]>;
  receiptReadableId: string | null;
  jobReadableId: string | null;
  receiverId: string | null;
  itemName: string;
  itemTrackingType: string | null;
  supplierName: string | null;
  samples: InboundInspectionSample[];
  lotEntities: InspectionTrackedEntity[];
  issueTypes: IssueTypeListItem[];
  currentUserId: string;
  enforceFourEyes: boolean;
  open?: boolean;
  /** Detail path builder for disposition/sample actions (inbound vs lot). */
  detailPath?: (id: string) => string;
  /** In-Process inspection runs gating this Lot's Accept (Phase 3.5). */
  dependencies?: InProcessDependencyRow[];
};

export default function InboundInspectionLotView({
  inspection,
  inspectionDocumentId,
  inspectionPlan = [],
  linkedDocument,
  sampleMeasurements = {},
  receiptReadableId,
  jobReadableId,
  receiverId,
  itemName,
  itemTrackingType,
  supplierName,
  samples,
  lotEntities,
  issueTypes,
  currentUserId,
  enforceFourEyes,
  open = true,
  detailPath = path.to.inboundInspection,
  dependencies = []
}: InboundInspectionLotViewProps) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const canUpdate = permissions.has({ "quality.inspections": "Edit" });
  const [items] = useItems();
  const dependencyFetcher = useFetcher();

  // Serial parts are inspected by scanning a discrete tracked entity. Batch /
  // inventory / non-inventory parts record pass/fail for each sampled item
  // without a tracked entity.
  const isSerial = itemTrackingType === "Serial";

  const scannerDisclosure = useDisclosure();
  const rejectConfirmDisclosure = useDisclosure();
  const acceptConfirmDisclosure = useDisclosure();
  const partialConfirmDisclosure = useDisclosure();
  const [expandedSampleIds, setExpandedSampleIds] = useState<
    Record<string, boolean>
  >({});

  const toggleSampleMeasurements = (sampleId: string) => {
    setExpandedSampleIds((prev) => ({
      ...prev,
      [sampleId]: !prev[sampleId]
    }));
  };

  // Look up the item in the live items store so we show the current
  // readable id (and revision) even if the snapshot stored on the
  // inspection row is stale.
  const item = items.find((i) => i.id === inspection.itemId);
  // The store exposes `readableIdWithRevision` pre-computed; split it so we
  // can run it through getReadableIdWithRevision for consistent formatting.
  const [storeReadableId, storeRevision] = (() => {
    const combined = (item as any)?.readableIdWithRevision as
      | string
      | undefined;
    if (!combined) return [undefined, undefined] as const;
    const dot = combined.lastIndexOf(".");
    if (dot < 0) return [combined, undefined] as const;
    return [combined.slice(0, dot), combined.slice(dot + 1)] as const;
  })();
  const displayReadableId =
    storeReadableId != null
      ? getReadableIdWithRevision(storeReadableId, storeRevision)
      : (inspection.itemReadableId ?? "");
  const displayItemName = item?.name ?? itemName;

  const passes = samples.filter((s) => s.status === "Passed").length;
  const fails = samples.filter((s) => s.status === "Failed").length;
  const inspected = passes + fails;

  const batchLot = isBatchInspectionLot(lotEntities);
  const sampleColumnCount = (batchLot ? 5 : 4) + (inspectionDocumentId ? 1 : 0);
  const samplesRemaining = batchSamplesRemaining(
    inspection.sampleSize,
    inspected
  );

  const sampledIds = useMemo(
    () => new Set(samples.map((s) => s.trackedEntityId)),
    [samples]
  );
  const remaining = batchLot
    ? samplesRemaining > 0
      ? lotEntities
      : []
    : lotEntities.filter((e) => !sampledIds.has(e.id));

  const isJobSource = (inspection as any).sourceType === "Job";

  const showFourEyesWarning =
    !isJobSource &&
    enforceFourEyes &&
    !!receiverId &&
    receiverId === currentUserId;

  // The lot is "closed" only after the inspector has pressed Accept or Reject
  // (setting dispositionedAt + a terminal status). Partial is explicitly not
  // closed — the inspector can keep scanning and disposition again later.
  const lotClosed =
    inspection.dispositionedAt != null &&
    (inspection.status === "Passed" || inspection.status === "Failed");

  const unresolvedDependencies = dependencies.filter(
    (d) => d.required && d.status !== "Satisfied" && d.status !== "Waived"
  );

  const canAccept =
    !lotClosed &&
    inspected >= inspection.sampleSize &&
    fails <= inspection.acceptanceNumber &&
    unresolvedDependencies.length === 0;
  const canReject = !lotClosed && fails > inspection.acceptanceNumber;
  const canPartial = !lotClosed && inspected > 0;

  const failedTrackedEntityIds = samples
    .filter((s) => s.status === "Failed")
    .map((s) => s.trackedEntityId);

  const newIssueHref = `/x/issue/new?itemId=${encodeURIComponent(inspection.itemId)}&trackedEntityIds=${encodeURIComponent(failedTrackedEntityIds.join(","))}&sourceInspectionId=${encodeURIComponent(inspection.id)}`;

  const acceptUrl = `${detailPath(inspection.id)}/accept`;
  const rejectUrl = `${detailPath(inspection.id)}/reject`;
  const partialUrl = `${detailPath(inspection.id)}/partial`;
  const sampleActionUrl = `${detailPath(inspection.id)}/sample`;

  return (
    <ModalDrawerProvider type="drawer">
      <ModalDrawer
        open={open}
        onOpenChange={(next) => {
          if (!next) navigate(-1);
        }}
      >
        <ModalDrawerContent size="full">
          <ModalDrawerHeader>
            <ModalDrawerTitle>
              <Trans>Inspect</Trans> {displayReadableId || displayItemName}
            </ModalDrawerTitle>
          </ModalDrawerHeader>
          <ModalDrawerBody>
            <VStack spacing={4} className="w-full">
              {/* Summary */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full text-sm">
                <Kv
                  label={t`Item`}
                  value={displayReadableId}
                  sub={displayItemName}
                />
                <Kv
                  label={isJobSource ? t`Job` : t`Receipt`}
                  value={
                    isJobSource
                      ? (jobReadableId ?? "")
                      : (receiptReadableId ?? "")
                  }
                  sub={isJobSource ? undefined : (supplierName ?? undefined)}
                />
                <Kv
                  label={t`Plan`}
                  value={
                    inspection.samplingPlanType === "AQL"
                      ? `AQL ${inspection.aql ?? ""} · Lvl ${inspection.inspectionLevel ?? ""} · ${inspection.severity ?? ""}`
                      : inspection.samplingPlanType
                  }
                  sub={
                    inspection.samplingStandard === "ANSI_Z1_4"
                      ? "ANSI/ASQ Z1.4"
                      : "ISO 2859-1"
                  }
                />
                <Kv
                  label={t`Sample`}
                  value={`${inspected} / ${inspection.sampleSize}`}
                  sub={`Ac ${inspection.acceptanceNumber} · Re ${inspection.rejectionNumber}${inspection.codeLetter ? ` · ${inspection.codeLetter}` : ""}`}
                />
              </div>

              {inspectionDocumentId && linkedDocument ? (
                <p className="text-sm text-muted-foreground w-full">
                  <Trans>Inspection document:</Trans>{" "}
                  <Link
                    to={path.to.inspectionDocument(inspectionDocumentId)}
                    className="underline text-foreground"
                  >
                    {linkedDocument.name}
                  </Link>
                </p>
              ) : (
                <p className="text-sm text-muted-foreground w-full">
                  <Trans>
                    No inspection document linked — record Pass/Fail only for
                    each sample.
                  </Trans>
                </p>
              )}

              {showFourEyesWarning && (
                <Alert variant="warning">
                  <LuTriangleAlert className="size-4" />
                  <AlertTitle>
                    <Trans>You received this lot</Trans>
                  </AlertTitle>
                  <AlertDescription>
                    <Trans>
                      Company policy asks for a different person to inspect
                      inbound items than the one who received them.
                    </Trans>
                  </AlertDescription>
                </Alert>
              )}

              {dependencies.length > 0 && (
                <div className="w-full border rounded-md overflow-hidden">
                  <div className="bg-muted text-xs text-muted-foreground px-3 py-2 font-medium">
                    <Trans>In-Process Inspection Dependencies</Trans>
                  </div>
                  <div className="divide-y">
                    {dependencies.map((dep) => {
                      const isUnresolved =
                        dep.required &&
                        dep.status !== "Satisfied" &&
                        dep.status !== "Waived";
                      return (
                        <div
                          key={dep.id}
                          className="flex items-center justify-between px-3 py-2 text-sm"
                        >
                          <span>
                            {dep.prerequisite?.inspectionId ??
                              dep.prerequisite?.id}
                          </span>
                          <HStack spacing={2}>
                            <Badge
                              variant={
                                dep.status === "Satisfied" ||
                                dep.status === "Waived"
                                  ? "green"
                                  : dep.status === "Failed"
                                    ? "red"
                                    : "secondary"
                              }
                            >
                              {dep.status}
                            </Badge>
                            {isUnresolved && canUpdate && (
                              <dependencyFetcher.Form
                                method="post"
                                action={path.to.inProcessDependencyWaive(
                                  dep.id
                                )}
                              >
                                <input
                                  type="hidden"
                                  name="reason"
                                  value="Waived from lot inspection"
                                />
                                <input
                                  type="hidden"
                                  name="redirectTo"
                                  value={detailPath(inspection.id)}
                                />
                                <Button
                                  type="submit"
                                  size="sm"
                                  variant="secondary"
                                >
                                  <Trans>Waive</Trans>
                                </Button>
                              </dependencyFetcher.Form>
                            )}
                          </HStack>
                        </div>
                      );
                    })}
                  </div>
                  {unresolvedDependencies.length > 0 && (
                    <p className="px-3 py-2 text-xs text-muted-foreground border-t">
                      <Trans>
                        Accept is blocked until required In-Process inspections
                        above are Satisfied or Waived.
                      </Trans>
                    </p>
                  )}
                </div>
              )}

              {/* Progress */}
              <BarProgress
                label={t`Progress`}
                value={`${inspected} / ${inspection.sampleSize} · ${fails} ${fails === 1 ? "failure" : "failures"} · Ac ${inspection.acceptanceNumber}`}
                progress={inspected}
                max={Math.max(1, inspection.sampleSize)}
                activeClassName={
                  fails > inspection.acceptanceNumber
                    ? "bg-red-500"
                    : "bg-emerald-500"
                }
              />

              {/* Scan button */}
              {!lotClosed && canUpdate && (
                <Button
                  leftIcon={<LuScan />}
                  onClick={scannerDisclosure.onOpen}
                  className="self-start"
                  isDisabled={
                    batchLot ? samplesRemaining <= 0 : remaining.length === 0
                  }
                >
                  {batchLot ? (
                    <Trans>Inspect Next Sample</Trans>
                  ) : (
                    <Trans>Inspect Next Item</Trans>
                  )}
                </Button>
              )}

              {/* Samples */}
              <div className="w-full border rounded-md overflow-hidden">
                <table className="text-sm w-full">
                  <thead className="bg-muted text-xs text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">
                        <Trans>Entity</Trans>
                      </th>
                      {batchLot && (
                        <th className="text-left px-3 py-2 font-medium">
                          <Trans>#</Trans>
                        </th>
                      )}
                      <th className="text-left px-3 py-2 font-medium">
                        <Trans>Result</Trans>
                      </th>
                      {inspectionDocumentId && (
                        <th className="text-left px-3 py-2 font-medium">
                          <Trans>Measurements</Trans>
                        </th>
                      )}
                      <th className="text-left px-3 py-2 font-medium">
                        <Trans>Inspector</Trans>
                      </th>
                      <th className="text-left px-3 py-2 font-medium">
                        <Trans>Notes</Trans>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {samples.length === 0 && (
                      <tr>
                        <td
                          colSpan={sampleColumnCount}
                          className="px-3 py-6 text-center text-muted-foreground"
                        >
                          <Trans>No samples inspected yet.</Trans>
                        </td>
                      </tr>
                    )}
                    {samples.map((s, idx) => {
                      const readable =
                        (s as { trackedEntity?: { readableId?: string } })
                          .trackedEntity?.readableId ??
                        s.trackedEntityId ??
                        null;
                      const sampleNum =
                        (s as { sampleIndex?: number }).sampleIndex ?? idx + 1;
                      const measurements = sampleMeasurements[s.id] ?? [];
                      const measurementSummary = summarizeMeasurements(
                        measurements,
                        inspectionPlan.length
                      );
                      const canExpand =
                        !!inspectionDocumentId && measurements.length > 0;
                      const isExpanded = !!expandedSampleIds[s.id];
                      return (
                        <Fragment key={s.id}>
                          <tr className="border-t">
                            <td className="px-3 py-2">
                              <div className="flex flex-col">
                                <span className="font-mono text-sm">
                                  {readable ??
                                    s.trackedEntityId ??
                                    t`Sample ${idx + 1}`}
                                </span>
                                {readable && (
                                  <span className="text-xs text-muted-foreground">
                                    {s.trackedEntityId}
                                  </span>
                                )}
                              </div>
                            </td>
                            {batchLot && (
                              <td className="px-3 py-2 text-muted-foreground">
                                {sampleNum}
                              </td>
                            )}
                            <td className="px-3 py-2">
                              {s.status === "Passed" ? (
                                <Badge variant="green">
                                  <LuCircleCheck className="size-3 mr-1" />{" "}
                                  Passed
                                </Badge>
                              ) : s.status === "Failed" ? (
                                <Badge variant="red">
                                  <LuCircleX className="size-3 mr-1" /> Failed
                                </Badge>
                              ) : (
                                <Badge variant="secondary">{s.status}</Badge>
                              )}
                              {(s as { statusOverridden?: boolean })
                                .statusOverridden && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  <Trans>overridden</Trans>
                                </span>
                              )}
                            </td>
                            {inspectionDocumentId && (
                              <td className="px-3 py-2 text-xs text-muted-foreground">
                                {canExpand ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleSampleMeasurements(s.id)
                                    }
                                    className={cn(
                                      "inline-flex items-center gap-1 text-left hover:text-foreground transition-colors",
                                      isExpanded && "text-foreground"
                                    )}
                                    aria-expanded={isExpanded}
                                  >
                                    {isExpanded ? (
                                      <LuChevronDown className="size-3.5 shrink-0" />
                                    ) : (
                                      <LuChevronRight className="size-3.5 shrink-0" />
                                    )}
                                    <span>{measurementSummary}</span>
                                  </button>
                                ) : (
                                  (measurementSummary ?? "—")
                                )}
                              </td>
                            )}
                            <td className="px-3 py-2">
                              {s.inspectedBy ? (
                                <EmployeeAvatar employeeId={s.inspectedBy} />
                              ) : (
                                ""
                              )}
                            </td>
                            <td className="px-3 py-2 text-muted-foreground">
                              {s.notes ?? ""}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="border-t">
                              <td
                                colSpan={sampleColumnCount}
                                className="px-3 py-3 bg-muted/30"
                              >
                                <SampleMeasurementsDetail
                                  plan={inspectionPlan}
                                  measurements={measurements}
                                />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </VStack>
          </ModalDrawerBody>
          <ModalDrawerFooter>
            <HStack spacing={2} className="w-full justify-between">
              <Button
                variant="secondary"
                leftIcon={<LuShieldAlert />}
                asChild
                isDisabled={failedTrackedEntityIds.length === 0}
              >
                <a href={newIssueHref} target="_blank" rel="noreferrer">
                  <Trans>Create Issue from Inspection</Trans>
                </a>
              </Button>
              <HStack spacing={2}>
                <Button
                  variant="secondary"
                  onClick={partialConfirmDisclosure.onOpen}
                  isDisabled={!canUpdate || !canPartial}
                >
                  <Trans>Partial</Trans>
                </Button>
                <Button
                  variant="destructive"
                  onClick={rejectConfirmDisclosure.onOpen}
                  isDisabled={!canUpdate || !canReject}
                >
                  <Trans>Reject Lot</Trans>
                </Button>
                <Button
                  onClick={acceptConfirmDisclosure.onOpen}
                  isDisabled={!canUpdate || !canAccept}
                >
                  <Trans>Accept Lot</Trans>
                </Button>
              </HStack>
            </HStack>
          </ModalDrawerFooter>
        </ModalDrawerContent>
      </ModalDrawer>

      {scannerDisclosure.isOpen && (
        <ScanInspectionSample
          inspectionId={inspection.id}
          isSerial={isSerial}
          remaining={remaining}
          batchLot={batchLot}
          samplesRemaining={samplesRemaining}
          sampleSize={inspection.sampleSize}
          inspectionPlan={inspectionPlan}
          inspectionDocumentPdfUrl={linkedDocument?.content?.pdfUrl ?? null}
          inspected={inspected}
          fails={fails}
          acceptanceNumber={inspection.acceptanceNumber}
          sampleActionUrl={sampleActionUrl}
          onClose={scannerDisclosure.onClose}
        />
      )}

      {acceptConfirmDisclosure.isOpen && (
        <Confirm
          action={acceptUrl}
          title={t`Accept lot?`}
          text={
            batchLot
              ? t`The batch will be released to Available. ${inspected} sample(s) were recorded against the required ${inspection.sampleSize}.`
              : isSerial
                ? t`${lotEntities.length - inspected} un-sampled entities will be released to Available. Sampled passes stay Available and sampled failures stay Rejected.`
                : t`The lot will be marked Passed. ${fails} sampled failure(s) are recorded for your records.`
          }
          confirmText={t`Accept Lot`}
          onCancel={acceptConfirmDisclosure.onClose}
          onSubmit={acceptConfirmDisclosure.onClose}
        />
      )}

      {partialConfirmDisclosure.isOpen && (
        <Confirm
          action={partialUrl}
          title={t`Mark lot as partial?`}
          text={
            isSerial
              ? t`Un-sampled entities will remain On Hold so you can keep inspecting and disposition later. Sampled outcomes are preserved.`
              : t`The lot stays open so you can keep inspecting and disposition later. Sampled outcomes are preserved.`
          }
          confirmText={t`Mark Partial`}
          onCancel={partialConfirmDisclosure.onClose}
          onSubmit={partialConfirmDisclosure.onClose}
        />
      )}

      {rejectConfirmDisclosure.isOpen && (
        <RejectLotModal
          action={rejectUrl}
          issueTypes={issueTypes}
          summary={
            isSerial
              ? t`Statistical acceptance failed, so the entire lot is considered non-conforming (ISO 9001:2015 §8.7). All ${lotEntities.length} entities — ${passes} sampled pass(es), ${fails} failure(s), and ${Math.max(0, lotEntities.length - inspected)} un-inspected — will be marked Rejected.`
              : t`Statistical acceptance failed, so the entire lot of ${inspection.lotSize} is considered non-conforming (ISO 9001:2015 §8.7) — ${passes} sampled pass(es) and ${fails} failure(s).`
          }
          onCancel={rejectConfirmDisclosure.onClose}
          onSubmit={rejectConfirmDisclosure.onClose}
        />
      )}
    </ModalDrawerProvider>
  );
}

function RejectLotModal({
  action,
  issueTypes,
  summary,
  onCancel,
  onSubmit
}: {
  action: string;
  issueTypes: IssueTypeListItem[];
  summary: string;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const { t } = useLingui();
  const fetcher = useFetcher<{}>();
  const submitted = useRef(false);
  const [createNcr, setCreateNcr] = useState(true);
  const [issueTypeId, setIssueTypeId] = useState<string>(
    issueTypes[0]?.id ?? ""
  );

  useEffect(() => {
    if (fetcher.state === "idle" && submitted.current) {
      onSubmit();
      submitted.current = false;
    }
  }, [fetcher.state, onSubmit]);

  const hasIssueTypes = issueTypes.length > 0;

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>
          <ModalTitle>
            <Trans>Reject Lot</Trans>
          </ModalTitle>
        </ModalHeader>
        <ModalBody>
          <VStack spacing={4}>
            <p className="text-sm text-muted-foreground">{summary}</p>
            <label className="flex items-center gap-2 w-full cursor-pointer">
              <Checkbox
                isChecked={createNcr}
                onCheckedChange={(checked) => setCreateNcr(!!checked)}
              />
              <span className="text-sm font-medium">
                <Trans>Open an NCR for MRB disposition</Trans>
              </span>
            </label>
            {createNcr &&
              (hasIssueTypes ? (
                <div className="flex flex-col gap-2 w-full">
                  <Label htmlFor="nonConformanceTypeId">
                    <Trans>Issue Type</Trans>
                  </Label>
                  <Select value={issueTypeId} onValueChange={setIssueTypeId}>
                    <SelectTrigger id="nonConformanceTypeId">
                      <SelectValue placeholder={t`Select an issue type`} />
                    </SelectTrigger>
                    <SelectContent>
                      {issueTypes.map((type) => (
                        <SelectItem key={type.id} value={type.id}>
                          {type.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <Alert variant="warning">
                  <LuTriangleAlert className="size-4" />
                  <AlertTitle>
                    <Trans>No issue types configured</Trans>
                  </AlertTitle>
                  <AlertDescription>
                    <Trans>
                      The lot will still be rejected, but an NCR cannot be
                      created until at least one Issue Type is configured.
                    </Trans>
                  </AlertDescription>
                </Alert>
              ))}
          </VStack>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onCancel}>
            <Trans>Cancel</Trans>
          </Button>
          <fetcher.Form
            method="post"
            action={action}
            onSubmit={() => (submitted.current = true)}
          >
            <input
              type="hidden"
              name="createNcr"
              value={createNcr ? "true" : "false"}
            />
            <input
              type="hidden"
              name="nonConformanceTypeId"
              value={createNcr ? issueTypeId : ""}
            />
            <Button
              variant="destructive"
              type="submit"
              isLoading={fetcher.state !== "idle"}
              isDisabled={
                fetcher.state !== "idle" ||
                (createNcr && hasIssueTypes && !issueTypeId)
              }
            >
              <Trans>Reject Lot</Trans>
            </Button>
          </fetcher.Form>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function summarizeMeasurements(
  measurements: InboundInspectionSampleMeasurementRow[],
  planLength: number
): string | null {
  if (measurements.length === 0) return null;
  const evaluable = measurements.filter((m) => m.inTolerance != null);
  if (evaluable.length === 0) return null;
  const inTolerance = evaluable.filter((m) => m.inTolerance).length;
  const label = `${inTolerance}/${evaluable.length} in tolerance`;
  if (evaluable.some((m) => m.inTolerance === false)) {
    return `${label} · failed`;
  }
  if (planLength > 0 && evaluable.length < planLength) {
    return `${label} · incomplete`;
  }
  return label;
}

function SampleMeasurementsDetail({
  plan,
  measurements
}: {
  plan: InspectionPlanRow[];
  measurements: InboundInspectionSampleMeasurementRow[];
}) {
  const byFeatureId = new Map(
    measurements.map((m) => [m.inspectionFeatureId, m] as const)
  );

  const rows =
    plan.length > 0
      ? plan.map((row) => {
          const measurement = byFeatureId.get(row.featureId);
          return {
            key: row.featureId,
            characteristic: row.label,
            description: row.description,
            nominalValue: row.nominalValue,
            tolerancePlus: row.tolerancePlus,
            toleranceMinus: row.toleranceMinus,
            unit: row.unit,
            measuredValue: measurement?.measuredValue ?? null,
            inTolerance: measurement?.inTolerance ?? null
          };
        })
      : // Plan missing (deleted document / stale link) — still show stored values.
        measurements.map((m) => ({
          key: m.id,
          characteristic: m.inspectionFeatureId,
          description: null as string | null,
          nominalValue: null as string | null,
          tolerancePlus: null as string | null,
          toleranceMinus: null as string | null,
          unit: null as string | null,
          measuredValue: m.measuredValue,
          inTolerance: m.inTolerance
        }));

  return (
    <div className="w-full border rounded-md overflow-hidden bg-background">
      <table className="text-sm w-full">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>
            <th className="text-left px-3 py-2 font-medium">
              <Trans>Characteristic</Trans>
            </th>
            <th className="text-left px-3 py-2 font-medium">
              <Trans>Nominal</Trans>
            </th>
            <th className="text-left px-3 py-2 font-medium">+</th>
            <th className="text-left px-3 py-2 font-medium">−</th>
            <th className="text-left px-3 py-2 font-medium">
              <Trans>Unit</Trans>
            </th>
            <th className="text-left px-3 py-2 font-medium">
              <Trans>Measured</Trans>
            </th>
            <th className="text-left px-3 py-2 font-medium">
              <Trans>Status</Trans>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t">
              <td className="px-3 py-2">
                <div className="font-medium">{row.characteristic}</div>
                {row.description && (
                  <div className="text-xs text-muted-foreground">
                    {row.description}
                  </div>
                )}
              </td>
              <td className="px-3 py-2 font-mono text-xs">
                {row.nominalValue ?? "—"}
              </td>
              <td className="px-3 py-2 font-mono text-xs">
                {row.tolerancePlus ?? "—"}
              </td>
              <td className="px-3 py-2 font-mono text-xs">
                {row.toleranceMinus ?? "—"}
              </td>
              <td className="px-3 py-2 text-xs">{row.unit ?? "—"}</td>
              <td className="px-3 py-2 font-mono text-xs">
                {row.measuredValue?.trim() ? row.measuredValue : "—"}
              </td>
              <td className="px-3 py-2">
                {row.inTolerance === true ? (
                  <Badge variant="green">
                    <Trans>In</Trans>
                  </Badge>
                ) : row.inTolerance === false ? (
                  <Badge variant="red">
                    <Trans>Out</Trans>
                  </Badge>
                ) : (
                  <Badge variant="secondary">—</Badge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Kv({
  label,
  value,
  sub
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex flex-col gap-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium truncate">{value || "—"}</span>
      {sub && (
        <span className="text-xs text-muted-foreground truncate">{sub}</span>
      )}
    </div>
  );
}
