// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import type { Database } from "../types";
import { defineMachine } from "./machine";

type InspectionDependencyStatus =
  Database["public"]["Enums"]["inspectionDependencyStatus"];

/**
 * Whether a required earlier inspection still blocks this one.
 * A new row copies the prerequisite's verdict. Waive is the only later move,
 * and only while the dependency is still unresolved.
 */
export const inspectionDependencyStatus =
  /* @__PURE__ */ defineMachine<InspectionDependencyStatus>({
    table: "inspectionDependency",
    column: "status",
    noun: "inspection dependency",
    states: ["Pending", "Satisfied", "Failed", "Waived", "Cancelled"],
    initial: ["Pending", "Satisfied", "Failed", "Cancelled"],
    moves: {
      Pending: ["Waived"],
      Satisfied: [],
      Failed: ["Waived"],
      Waived: [],
      Cancelled: ["Waived"]
    }
  });
