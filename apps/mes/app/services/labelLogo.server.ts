// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import { SUPABASE_INTERNAL_URL, SUPABASE_URL } from "@carbon/auth";
import type { Database } from "@carbon/database";
import type {
  ResolvedLabelLogo,
  ResolveLabelLogoOptions
} from "@carbon/documents/labels";
import { resolveLabelLogo as resolveLabelLogoBase } from "@carbon/documents/labels";
import type { DocumentTemplate } from "@carbon/documents/template";
import type { LabelSize } from "@carbon/utils/labels";
import type { SupabaseClient } from "@supabase/supabase-js";

export type { ResolvedLabelLogo, ResolveLabelLogoOptions };

/** Binds the shared label-logo resolver to this app's Supabase URL. */
export function resolveLabelLogo(
  company: { logoLight?: string | null; logoLightIcon?: string | null } | null,
  template: DocumentTemplate | null,
  labelSize: LabelSize,
  options?: Omit<ResolveLabelLogoOptions, "supabaseUrl">
): Promise<ResolvedLabelLogo | null> {
  return resolveLabelLogoBase(company, template, labelSize, {
    supabaseUrl: SUPABASE_URL ?? "",
    ...options
  });
}

type CompanyLogoPaths = {
  logoLight: string | null;
  logoLightIcon: string | null;
  /** The label's `company.*` variables, read in the same query. */
  name: string;
  city: string | null;
  countryCode: string | null;
};

/**
 * Reads the company's logo storage paths fresh (not `getCompany`'s
 * already-public-URL result — that one is shared with browser-facing callers,
 * and cannot be pointed at the internal URL without breaking those) and
 * expands them against the internal URL. Label routes feed this into
 * `resolveLabelLogo` instead of `getCompany`'s `logoLight`/`logoLightIcon`;
 * `getCompany`'s own result stays public and is still safe to use for
 * everything else a label route needs (name, text vars).
 */
export async function getCompanyLogoForLabel(
  client: SupabaseClient<Database>,
  companyId: string
): Promise<CompanyLogoPaths | null> {
  const { data } = await client
    .from("company")
    .select("logoLight, logoLightIcon, name, city, countryCode")
    .eq("id", companyId)
    .maybeSingle();

  if (!data) return null;

  const expand = (path: string | null) =>
    path
      ? `${SUPABASE_INTERNAL_URL}/storage/v1/object/public/public/${path}`
      : null;

  return {
    logoLight: expand(data.logoLight),
    logoLightIcon: expand(data.logoLightIcon),
    name: data.name,
    city: data.city,
    countryCode: data.countryCode
  };
}
