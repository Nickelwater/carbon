import type { Database } from "@carbon/database";
import type { SupabaseClient } from "@supabase/supabase-js";

type VersionRow = {
  id: string;
  documentFamilyId?: string | null;
  rootInspectionDocumentId?: string | null;
};

/**
 * When a plan version becomes Active, point item policies and Receipt
 * assignments that named another version of the same plan at this one.
 * Fork versions share `documentFamilyId`. Upstream versions share a root.
 * `documentFamilyId` stays on the table; generated types follow the root
 * until the next type generation, so this read is untyped.
 */
export async function rewireSamplingPlansToActiveInspectionDocument(
  client: SupabaseClient<Database>,
  activatedDocumentId: string,
  companyId: string
) {
  const documents = client.from.bind(client) as (
    table: "inspectionDocument"
  ) => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string
      ) => {
        eq: (
          column: string,
          value: string
        ) => {
          single: () => Promise<{
            data: VersionRow | null;
            error: { message: string } | null;
          }>;
          neq: (
            column: string,
            value: string
          ) => Promise<{
            data: { id: string }[] | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };

  const docResult = await documents("inspectionDocument")
    .select("id, documentFamilyId, rootInspectionDocumentId")
    .eq("id", activatedDocumentId)
    .eq("companyId", companyId)
    .single();

  if (docResult.error || !docResult.data) {
    return { data: null, error: docResult.error };
  }

  const familyId = docResult.data.documentFamilyId;
  const rootId = docResult.data.rootInspectionDocumentId;
  const siblings = familyId
    ? await documents("inspectionDocument")
        .select("id")
        .eq("documentFamilyId", familyId)
        .eq("companyId", companyId)
        .neq("id", activatedDocumentId)
    : await documents("inspectionDocument")
        .select("id")
        .eq("rootInspectionDocumentId", rootId ?? activatedDocumentId)
        .eq("companyId", companyId)
        .neq("id", activatedDocumentId);

  const siblingIds = (siblings.data ?? []).map((row) => row.id);
  if (siblingIds.length === 0) {
    return { data: { updated: 0 }, error: null };
  }

  const policyResult = await client
    .from("itemInspectionPolicy")
    .update({ inspectionDocumentId: activatedDocumentId })
    .eq("companyId", companyId)
    .in("inspectionDocumentId", siblingIds)
    .select("itemId");

  if (policyResult.error) {
    return { data: null, error: policyResult.error };
  }

  const assignmentResult = await client
    .from("itemInspectionDocumentAssignment")
    .update({ inspectionDocumentId: activatedDocumentId })
    .eq("companyId", companyId)
    .in("inspectionDocumentId", siblingIds)
    .select("itemId");

  if (assignmentResult.error) {
    return { data: null, error: assignmentResult.error };
  }

  return {
    data: {
      updated:
        (policyResult.data ?? []).length + (assignmentResult.data ?? []).length
    },
    error: null
  };
}
