// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import type { Database } from "../types";
import { defineMachine } from "./machine";

type InspectionStatusType = Database["public"]["Enums"]["inspectionStatusType"];

/**
 * Legacy inbound lot, kept until those rows are cut over to `inspection`.
 * Same verdicts as an inspection lot.
 */
export const inboundInspectionStatus = /* @__PURE__ */ defineMachine<
  InspectionStatusType,
  "closed"
>({
  table: "inboundInspection",
  column: "status",
  noun: "inbound inspection",
  states: [
    "Pending",
    "In Progress",
    "Passed",
    "Failed",
    "Partial",
    "Cancelled"
  ],
  initial: ["Pending"],
  moves: {
    Pending: ["In Progress", "Passed", "Failed", "Partial", "Cancelled"],
    "In Progress": ["Pending", "Passed", "Failed", "Partial", "Cancelled"],
    Passed: ["Cancelled"],
    Failed: ["Cancelled"],
    Partial: ["Cancelled"],
    Cancelled: []
  },
  sets: {
    closed: ["Passed", "Failed", "Partial", "Cancelled"]
  }
});
