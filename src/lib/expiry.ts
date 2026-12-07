import { EXPIRY_CRITICAL_DAYS, EXPIRY_WARNING_DAYS } from "./constants";
import type { InventoryItem } from "./types";

export type ExpiryAssessment = {
  daysToExpiry: number;
  status: "expired" | "critical" | "warning" | "ok";
  projectedUnitsConsumedBeforeExpiry: number;
  atRiskUnits: number;
  recommendedAction: "discard" | "transfer-out" | "prioritise-use" | "none";
  reason: string;
};

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Assesses expiry risk using FEFO stock reasoning. Time complexity: O(1). */
export function assessExpiry(item: InventoryItem, today = new Date()): ExpiryAssessment {
  const expiry = new Date(`${item.expiryDate}T00:00:00`);
  const daysToExpiry = Math.max(
    0,
    Math.ceil((startOfDay(expiry).getTime() - startOfDay(today).getTime()) / 86_400_000),
  );
  const isExpired = expiry.getTime() < startOfDay(today).getTime();
  const dailyUse = Math.max(0, item.avgDailyConsumption);
  const projectedUnitsConsumedBeforeExpiry = Math.round(dailyUse * daysToExpiry);
  const atRiskUnits = isExpired
    ? item.currentStock
    : Math.max(0, item.currentStock - projectedUnitsConsumedBeforeExpiry);

  let status: ExpiryAssessment["status"];
  let recommendedAction: ExpiryAssessment["recommendedAction"];
  let reason: string;
  if (isExpired) {
    status = "expired";
    recommendedAction = "discard";
    reason = "The batch has expired and should be quarantined or discarded per local policy.";
  } else if (daysToExpiry <= EXPIRY_CRITICAL_DAYS) {
    status = "critical";
    recommendedAction = atRiskUnits > 0 ? "transfer-out" : "prioritise-use";
    reason = atRiskUnits > 0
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
    daysToExpiry: isExpired ? -1 : daysToExpiry,
    status,
    projectedUnitsConsumedBeforeExpiry,
    atRiskUnits,
    recommendedAction,
    reason,
  };
}
