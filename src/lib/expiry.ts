import { EXPIRY_CRITICAL_DAYS, EXPIRY_WARNING_DAYS } from "./constants";
import { getAverageDailyConsumption } from "./consumption";
import { daysBetween } from "./dates";
import type { InventoryItem } from "./types";

export type ExpiryStatus = "expired" | "critical" | "warning" | "ok";
export type ExpiryAction = "discard" | "transfer-out" | "prioritise-use" | "none";

export type ExpiryAssessment = {
  daysToExpiry: number;
  expired: boolean;
  status: ExpiryStatus;
  projectedUnitsConsumedBeforeExpiry: number;
  atRiskUnits: number;
  recommendedAction: ExpiryAction;
  reason: string;
};

/** Assesses expiry risk using FEFO stock reasoning. Time complexity: O(1). */
export function assessExpiry(item: InventoryItem, today = new Date()): ExpiryAssessment {
  const expiry = new Date(`${item.expiryDate}T00:00:00`);
  const rawDaysToExpiry = daysBetween(today, expiry);
  const expired = rawDaysToExpiry < 0;
  const daysToExpiry = Math.max(0, rawDaysToExpiry);
  const dailyUse = getAverageDailyConsumption(item);
  const projectedUnitsConsumedBeforeExpiry = Math.round(dailyUse * daysToExpiry);
  const atRiskUnits = expired
    ? item.currentStock
    : Math.max(0, item.currentStock - projectedUnitsConsumedBeforeExpiry);

  let status: ExpiryAssessment["status"];
  let recommendedAction: ExpiryAssessment["recommendedAction"];
  let reason: string;
  if (expired) {
    status = "expired";
    recommendedAction = "discard";
    reason = "The batch has expired and should be quarantined or discarded per local policy.";
  } else if (daysToExpiry <= EXPIRY_CRITICAL_DAYS) {
    status = "critical";
    recommendedAction = atRiskUnits > 0 ? "transfer-out" : "prioritise-use";
    reason =
      atRiskUnits > 0
        ? `${atRiskUnits} units may remain after normal consumption before expiry.`
        : "The batch expires soon, so FEFO priority is recommended.";
  } else if (daysToExpiry <= EXPIRY_WARNING_DAYS) {
    status = "warning";
    recommendedAction = atRiskUnits > 0 ? "transfer-out" : "prioritise-use";
    reason = `${atRiskUnits} units are at risk within the 90-day warning window.`;
  } else {
    status = "ok";
    recommendedAction = "none";
    reason = "Expected consumption and expiry are sufficiently aligned.";
  }

  return {
    daysToExpiry,
    expired,
    status,
    projectedUnitsConsumedBeforeExpiry,
    atRiskUnits,
    recommendedAction,
    reason,
  };
}
