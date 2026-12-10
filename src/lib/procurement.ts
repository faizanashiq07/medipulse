import { SUPPLY_DAYS_TARGET } from "./constants";
import { addCalendarDays, daysBetween, toDateOnly } from "./dates";
import type { InventoryItem } from "./types";
import { getAverageDailyConsumption } from "./consumption";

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
  const reorderDate = addCalendarDays(today, Math.floor(reorderOffset));
  const target = Math.max(item.minStock, item.safetyStock, dailyUse * SUPPLY_DAYS_TARGET);
  const deliveryIsUsable =
    item.expectedDeliveryDate !== null &&
    daysBetween(today, new Date(`${item.expectedDeliveryDate}T00:00:00`)) >= 0;
  const usableIncomingQuantity = deliveryIsUsable ? item.incomingQuantity : 0;
  const orderQuantity = Math.max(
    0,
    Math.ceil(target - item.currentStock - usableIncomingQuantity),
  );
  let urgency: ProcurementPlan["urgency"] = "routine";
  if (reorderOffset <= 0) urgency = "today";
  else if (reorderOffset <= leadTimeDays) urgency = "urgent";
  else if (reorderOffset <= leadTimeDays + bufferDays) urgency = "planned";

  return {
    reorderByDate: toDateOnly(reorderDate),
    orderQuantity,
    leadTimeDays,
    urgency,
    reason: `Target cover uses recent consumption (${dailyUse.toFixed(1)} units/day), ${leadTimeDays}-day supplier lead time, and ${bufferDays}-day safety buffer.`,
  };
}
