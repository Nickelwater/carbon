// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { error } from "@carbon/auth";
import { authorize } from "@carbon/auth/auth.server";
import { flash } from "@carbon/auth/session.server";
import { VStack } from "@carbon/react";
import { redirect } from "@carbon/utils/redirect";
import { msg } from "@lingui/core/macro";
import type { LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData } from "react-router";
import { getInboundInspections } from "~/modules/quality/quality.service";
import InboundInspectionsTable from "~/modules/quality/ui/InboundInspections/InboundInspectionsTable";
import type { Handle } from "~/utils/handle";
import { path } from "~/utils/path";
import { getGenericQueryFilters } from "~/utils/query";

export const handle: Handle = {
  realtime: ["inspection"],
  breadcrumb: msg`Inbound Inspections`,
  to: path.to.inboundInspections
};

export async function loader({ request }: LoaderFunctionArgs) {
  const { client, companyId } = await authorize(request, {
    "quality.inspections": "View"
  });

  const url = new URL(request.url);
  const searchParams = new URLSearchParams(url.search);
  const search = searchParams.get("search");
  const status = searchParams.get("status");
  const { limit, offset, sorts, filters } =
    getGenericQueryFilters(searchParams);

  const inspections = await getInboundInspections(client, companyId, {
    search,
    status,
    sourceType: "Receipt",
    limit,
    offset,
    sorts,
    filters
  });

  if (inspections.error) {
    throw redirect(
      path.to.quality,
      await flash(
        request,
        error(inspections.error, "Failed to load inbound inspections")
      )
    );
  }

  return {
    inspections: inspections.data ?? [],
    count: inspections.count ?? 0
  };
}

export default function InboundInspectionsRoute() {
  const { inspections, count } = useLoaderData<typeof loader>();

  return (
    <VStack spacing={0} className="h-full">
      <InboundInspectionsTable
        data={inspections}
        count={count}
        variant="inbound"
      />
      <Outlet />
    </VStack>
  );
}
