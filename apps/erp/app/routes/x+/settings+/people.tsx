// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { error } from "@carbon/auth";
import { authorize } from "@carbon/auth/auth.server";
import { flash } from "@carbon/auth/session.server";
import { SUBJECT_RULES } from "@carbon/ee/permission-grants";
import { validator } from "@carbon/form";
import { useAction } from "@carbon/query";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Copy,
  HStack,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  ModalTitle,
  ScrollArea,
  Switch,
  toast,
  VStack
} from "@carbon/react";
import { redirect } from "@carbon/utils/redirect";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useCallback, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { z } from "zod";
import { zfd } from "zod-form-data";
import { SettingsPage, SettingsPageHeading } from "~/components/SettingsPage";
import { UpgradeOverlayUpgradeButton } from "~/components/UpgradeOverlay";
import { usePlanGate } from "~/hooks/usePlanGate";
import { settingsToggle } from "~/modules/settings/settings.models";
import { updatePayPeriodSettings } from "~/modules/settings/settings.service";
import type { Handle } from "~/utils/handle";
import { path } from "~/utils/path";

export const handle: Handle = {
  breadcrumb: msg`People`,
  to: path.to.peopleSettings
};

export async function loader({ request }: LoaderFunctionArgs) {
  const { api } = await authorize(request, { "settings.people": "View" });

  const companySettings = await api.settings.getCompanySettings({});

  if (!companySettings.data)
    throw redirect(
      path.to.settings,
      await flash(
        request,
        error(companySettings.error, "Failed to get company settings")
      )
    );
  return { companySettings: companySettings.data };
}

// One switch per setting, told apart by its intent. The Timecards switch
// moved to Settings → Time. Pay period stays here: the punch grid reads it.
const peopleSettingsForm = z.discriminatedUnion("intent", [
  settingsToggle("console", "consoleEnabled")
]);

const payPeriodForm = z.object({
  intent: z.literal("payPeriod"),
  payPeriodLengthDays: zfd.numeric(
    z.number().refine((n) => n === 7 || n === 14, {
      message: "Pay period must be 7 or 14 days"
    })
  ),
  payPeriodAnchorDate: z.string().min(1, { message: "Anchor date is required" })
});

export async function action(args: ActionFunctionArgs) {
  const intent = (await args.request.clone().formData()).get("intent");
  if (intent === "payPeriod") {
    const { client, companyId } = await authorize(args.request, {
      "settings.people": "Edit"
    });
    const validation = await validator(payPeriodForm).validate(
      await args.request.formData()
    );
    if (validation.error) {
      return { success: false, message: "Invalid pay period settings" };
    }
    const update = await updatePayPeriodSettings(client, companyId, {
      payPeriodLengthDays: validation.data.payPeriodLengthDays,
      payPeriodAnchorDate: validation.data.payPeriodAnchorDate
    });
    if (update.error) return { success: false, message: update.error.message };
    return { success: true, message: "Pay period settings updated" };
  }

  const input = await validator(peopleSettingsForm).request(args);
  if ("invalid" in input) return input.invalid;
  const { api } = await authorize(args.request);
  return api.settings.updatePeopleSettings(input.data);
}

export default function PeopleSettingsRoute() {
  const { companySettings } = useLoaderData<typeof loader>();
  const { t } = useLingui();
  // Enterprise: console (kiosk) mode needs role authoring's plan feature, the
  // one `updateConsoleSetting` locks and `isConsoleModeEnabledForCompany` reads.
  const { isGated: consoleGated } = usePlanGate({
    feature: SUBJECT_RULES.role.feature
  });
  const [showPinModal, setShowPinModal] = useState(false);
  const [generatedPin, setGeneratedPin] = useState<string | null>(null);
  const fetcher = useAction<typeof action>({
    onSuccess: (result) => {
      if ("message" in result) {
        toast.success(result.message);
        return;
      }
      const { data } = result;
      if (!data) return;
      if ("pin" in data && data.pin) {
        // Shown once: the PIN is stored hashed and can never be read back.
        setGeneratedPin(data.pin);
        setShowPinModal(true);
      } else if ("pinError" in data && data.pinError) {
        toast.error(
          t`Console mode enabled, but ${data.pinError.toLowerCase()}. Set one from Users → Employees → Set Console PIN.`
        );
      } else {
        toast.success(t`Console mode settings updated`);
      }
    }
  });

  const isToggling = fetcher.state !== "idle";

  const handleConsoleToggle = useCallback(
    (checked: boolean) => {
      fetcher.submit(
        { intent: "console", enabled: String(checked) },
        { method: "POST" }
      );
    },
    [fetcher]
  );

  return (
    <ScrollArea className="w-full h-[calc(100dvh-var(--topbar-height)-var(--content-inset))]">
      <SettingsPage className="gap-4">
        <SettingsPageHeading>
          <Trans>People</Trans>
        </SettingsPageHeading>

        <Card>
          <CardHeader>
            <CardTitle>
              <Trans>Console Mode</Trans>
            </CardTitle>
            <CardDescription>
              <Trans>
                Enable shared workstation mode for MES terminals. Operators
                identify themselves via PIN before performing work.
              </Trans>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HStack className="justify-between items-center">
              <VStack className="items-start" spacing={1}>
                <HStack className="items-center gap-2 max-md:flex-wrap">
                  <span className="font-medium">
                    {(companySettings as any).consoleEnabled ? (
                      <Trans>Console mode is enabled</Trans>
                    ) : (
                      <Trans>Console mode is disabled</Trans>
                    )}
                  </span>
                  <Badge variant="yellow" className="max-md:shrink-0">
                    <Trans>Beta</Trans>
                  </Badge>
                </HStack>

                <span className="text-sm text-muted-foreground">
                  {consoleGated ? (
                    <Trans>Available on the Business plan</Trans>
                  ) : (companySettings as any).consoleEnabled ? (
                    <Trans>
                      Operators can use shared workstations with PIN
                      authentication.
                    </Trans>
                  ) : (
                    <Trans>Enable to allow shared workstation mode.</Trans>
                  )}
                </span>
              </VStack>
              {consoleGated ? (
                <UpgradeOverlayUpgradeButton />
              ) : (
                <Switch
                  aria-label={t`Console Mode`}
                  checked={(companySettings as any).consoleEnabled ?? false}
                  onCheckedChange={handleConsoleToggle}
                  disabled={isToggling}
                />
              )}
            </HStack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <Trans>Pay period</Trans>
            </CardTitle>
            <CardDescription>
              <Trans>
                The punch grid groups clocks into this period. Turn timecards on
                at Settings → Time. Clocks themselves are under People →
                Timeclocks.
              </Trans>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fetcher.Form method="post" className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="intent" value="payPeriod" />
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">
                  <Trans>Pay period length</Trans>
                </span>
                <select
                  name="payPeriodLengthDays"
                  defaultValue={String(
                    companySettings.payPeriodLengthDays ?? 7
                  )}
                  className="h-10 rounded-md border border-border bg-background px-3"
                >
                  <option value="7">Weekly (7 days)</option>
                  <option value="14">Biweekly (14 days)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">
                  <Trans>Period anchor date</Trans>
                </span>
                <input
                  type="date"
                  name="payPeriodAnchorDate"
                  required
                  defaultValue={(
                    companySettings.payPeriodAnchorDate ?? ""
                  ).slice(0, 10)}
                  className="h-10 rounded-md border border-border bg-background px-3"
                />
              </label>
              <div className="sm:col-span-2">
                <Button type="submit" isDisabled={isToggling}>
                  <Trans>Save pay period</Trans>
                </Button>
              </div>
            </fetcher.Form>
          </CardContent>
        </Card>
      </SettingsPage>

      {generatedPin && (
        <Modal
          open={showPinModal}
          onOpenChange={(open) => !open && setShowPinModal(false)}
        >
          <ModalOverlay />
          <ModalContent>
            <ModalHeader>
              <ModalTitle>
                <Trans>Your Console PIN</Trans>
              </ModalTitle>
            </ModalHeader>
            <ModalBody>
              <VStack spacing={4}>
                <p className="text-sm text-muted-foreground">
                  <Trans>
                    Console mode has been enabled. Use this PIN to identify
                    yourself at MES terminals.
                  </Trans>
                </p>
                <div className="flex items-center justify-center gap-3">
                  <span className="font-mono text-3xl tracking-[0.4em]">
                    {generatedPin}
                  </span>
                  <Copy text={generatedPin} />
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  <Trans>This PIN will not be shown again.</Trans>
                </p>
              </VStack>
            </ModalBody>
            <ModalFooter>
              <HStack>
                <Button onClick={() => setShowPinModal(false)}>
                  <Trans>Done</Trans>
                </Button>
              </HStack>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </ScrollArea>
  );
}
