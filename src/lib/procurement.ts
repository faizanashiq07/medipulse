import { SUPPLY_DAYS_TARGET } from "./constants";
import type { InventoryItem } from "./types";
import { getAverageDailyConsumption } from "./stockout";

export type ProcurementPlan = {
  reorderByDate: string;
  orderQuantity: number;
  leadTimeDays: number;
  urgency: "today" | "urgent" | "planned" | "routine";
  reason: string;
};

/** Builds a lead-time-aware procurement plan. Time complexity: O(n) where n is history length. */
export function planProcurement(
  item: InventoryItem,
  safetyDays: number,
  today = new Date(),
): ProcurementPlan {
  const dailyUse = getAverageDailyConsumption(item);
  const leadTimeDays = Math.max(0, item.supplierLeadTimeDays);
  const bufferDays = Math.max(0, safetyDays);
  const stockoutDays = dailyUse > 0 ? item.currentStock / dailyUse : Number.POSITIVE_INFINITY;
  const reorderOffset = Number.isFinite(stockoutDays)
    ? Math.max(0, stockoutDays - leadTimeDays - bufferDays)
    : 365;
  const reorderDate = new Date(today);
  reorderDate.setDate(reorderDate.getDate() + Math.floor(reorderOffset));
  const target = Math.max(
    item.minStock,
    item.safetyStock,
    dailyUse * SUPPLY_DAYS_TARGET,
  );
  const orderQuantity = Math.max(
    0,
    Math.ceil(target - item.currentStock - item.incomingQuantity),
  );
  let urgency: ProcurementPlan["urgency"] = "routine";
  if (reorderOffset <= 0) urgency = "today";
  else if (reorderOffset <= leadTimeDays) urgency = "urgent";
  else if (reorderOffset <= leadTimeDays + bufferDays) urgency = "planned";

  return {
    reorderByDate: reorderDate.toISOString().slice(0, 10),
    orderQuantity,
    leadTimeDays,
    urgency,
    reason: `Target cover uses recent consumption (${dailyUse.toFixed(1)} units/day), ${leadTimeDays}-day supplier lead time, and ${bufferDays}-day safety buffer.`,
  };
}
