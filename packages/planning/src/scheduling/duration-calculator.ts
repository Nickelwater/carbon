// SPDX-License-Identifier: AGPL-3.0-only
// Carbon (github.com/crbnos/carbon). Modified or adapted versions of this file,
// including ports, remain AGPLv3; serving them over a network requires releasing their source.

import {
  convertTimeToMilliseconds,
  normalizeTimeToHours,
  resolveDurationQuantity
} from "../operation-time.ts";
import { HOUR_MS } from "./date-utils.ts";
import type { BaseOperation } from "./types.ts";

const HOURS_PER_WORKDAY = 8;

/** The fields of an operation its time standards are read from. */
type OperationTimes = Pick<
  BaseOperation,
  | "operationQuantity"
  | "quantityComplete"
  | "partsPerCycle"
  | "timeBasis"
  | "setupTime"
  | "setupUnit"
  | "laborTime"
  | "laborUnit"
  | "machineTime"
  | "machineUnit"
>;

function durationQuantityFor(
  operation: Pick<
    BaseOperation,
    "operationQuantity" | "partsPerCycle" | "timeBasis"
  >
): number {
  return resolveDurationQuantity({
    partQuantity: operation.operationQuantity ?? 1,
    partsPerCycle: operation.partsPerCycle,
    timeBasis: operation.timeBasis
  });
}

function convertToHours(
  time: number | null | undefined,
  unit: string | null | undefined,
  operation: OperationTimes
): number {
  if (!time || !unit) return 0;
  const { fixedHours, hoursPerUnit } = normalizeTimeToHours(time, unit);
  const quantity = durationQuantityFor(operation);
  return fixedHours + hoursPerUnit * quantity;
}

function convertToMilliseconds(
  time: number | null | undefined,
  unit: string | null | undefined,
  operation: OperationTimes
): number {
  if (!time || !unit) return 0;
  return convertTimeToMilliseconds(time, unit, durationQuantityFor(operation));
}

/**
 * Calculate the total duration of an operation in hours
 * Total = setup + max(labor, machine) since labor and machine can overlap
 */
export function calculateDurationHours(operation: BaseOperation): number {
  const setupHours = convertToHours(
    operation.setupTime,
    operation.setupUnit,
    operation
  );
  const laborHours = convertToHours(
    operation.laborTime,
    operation.laborUnit,
    operation
  );
  const machineHours = convertToHours(
    operation.machineTime,
    operation.machineUnit,
    operation
  );

  return setupHours + Math.max(laborHours, machineHours);
}

/**
 * Hours a person is hands-on at the START of the operation: setup + labor.
 * The machine runs the remaining max(0, machine - labor) unattended. When
 * labor >= machine this equals calculateDurationHours (fully attended).
 */
export function calculateAttendedHours(operation: BaseOperation): number {
  const setupHours = convertToHours(
    operation.setupTime,
    operation.setupUnit,
    operation
  );
  const laborHours = convertToHours(
    operation.laborTime,
    operation.laborUnit,
    operation
  );

  return setupHours + laborHours;
}

/**
 * Calculate the total duration of an operation in working days
 * Rounds up to at least 1 day
 */
export function calculateDurationDays(
  operation: BaseOperation,
  hoursPerDay: number = HOURS_PER_WORKDAY
): number {
  const hours = calculateDurationHours(operation);
  return Math.max(Math.ceil(hours / hoursPerDay), 1);
}

/**
 * Calculate the total duration of an operation in milliseconds
 * Used for load balancing calculations
 */
export function calculateDurationMs(operation: BaseOperation): number {
  const setupMs = convertToMilliseconds(
    operation.setupTime,
    operation.setupUnit,
    operation
  );
  const laborMs = convertToMilliseconds(
    operation.laborTime,
    operation.laborUnit,
    operation
  );
  const machineMs = convertToMilliseconds(
    operation.machineTime,
    operation.machineUnit,
    operation
  );

  return setupMs + Math.max(laborMs, machineMs);
}

/**
 * Calculate detailed duration breakdown for an operation
 */
export function calculateDurationBreakdown(operation: OperationTimes): {
  setupHours: number;
  laborHours: number;
  machineHours: number;
  totalHours: number;
  totalDays: number;
  totalMs: number;
} {
  const setupHours = convertToHours(
    operation.setupTime,
    operation.setupUnit,
    operation
  );
  const laborHours = convertToHours(
    operation.laborTime,
    operation.laborUnit,
    operation
  );
  const machineHours = convertToHours(
    operation.machineTime,
    operation.machineUnit,
    operation
  );

  const totalHours = setupHours + Math.max(laborHours, machineHours);
  const totalDays = Math.max(Math.ceil(totalHours / HOURS_PER_WORKDAY), 1);
  const totalMs = totalHours * HOUR_MS;

  return {
    setupHours,
    laborHours,
    machineHours,
    totalHours,
    totalDays,
    totalMs
  };
}

/**
 * Remaining-work fractions for a (possibly started) operation, so the schedule
 * reserves only the work left to do — not the full standard content — anchored
 * at now.
 *
 * - `work` scales labor and machine time by the quantity still to run:
 *   clamp(1 − quantityComplete / max(operationQuantity, 1), 0, 1).
 * - `setup` is 1 until any production event exists on the operation, then 0
 *   (setup is a one-time cost — once the machine is set up it stays set up).
 *
 * Quantity-proportional only (per spec): remaining time is derived from
 * quantity, never from productionEvent durations.
 */
export function remainingFractions(
  op: {
    operationQuantity?: number | null;
    quantityComplete?: number | null;
  },
  hasProductionEvent: boolean
): { setup: number; work: number } {
  const complete = op.quantityComplete ?? 0;
  const total = Math.max(op.operationQuantity ?? 1, 1);
  const work = Math.min(Math.max(1 - complete / total, 0), 1);
  const setup = hasProductionEvent ? 0 : 1;
  return { setup, work };
}

/**
 * The hours a (possibly started) operation still needs, split the way the
 * scheduler books them: `remainingFractions` nets each part, `durationHours`
 * is setup + max(labor, machine) and `attendedHours` the hands-on part
 * (setup + labor, never more than the duration).
 */
export function remainingWorkHours(
  op: OperationTimes,
  hasProductionEvent: boolean
): {
  setupHours: number;
  laborHours: number;
  machineHours: number;
  durationHours: number;
  attendedHours: number;
} {
  const { setup, work } = remainingFractions(op, hasProductionEvent);
  const breakdown = calculateDurationBreakdown(op);
  const setupHours = breakdown.setupHours * setup;
  const laborHours = breakdown.laborHours * work;
  const machineHours = breakdown.machineHours * work;
  const durationHours = setupHours + Math.max(laborHours, machineHours);
  return {
    setupHours,
    laborHours,
    machineHours,
    durationHours,
    attendedHours: Math.min(setupHours + laborHours, durationHours)
  };
}

export { convertToHours, convertToMilliseconds, HOURS_PER_WORKDAY };
