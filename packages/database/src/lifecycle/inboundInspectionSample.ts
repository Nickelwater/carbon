// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import type { Database } from "../types";
import { defineMachine } from "./machine";

type InspectionSampleStatusType =
  Database["public"]["Enums"]["inspectionSampleStatusType"];

/**
 * One sampled unit on a legacy inbound inspection. Same verdicts as `inspectionSample`.
 */
export const inboundInspectionSampleStatus =
  /* @__PURE__ */ defineMachine<InspectionSampleStatusType>({
    table: "inboundInspectionSample",
    column: "status",
    noun: "inbound inspection sample",
    states: ["Pending", "Passed", "Failed"],
    initial: ["Pending"],
    moves: {
      Pending: ["Passed", "Failed"],
      Passed: ["Pending", "Failed"],
      Failed: ["Pending", "Passed"]
    }
  });
