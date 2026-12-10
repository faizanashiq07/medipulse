import type { InventoryItem } from "./types";

/** Uses valid weekly history where available, with the recorded daily rate as fallback. */
export function getAverageDailyConsumption(item: InventoryItem): number {
  const validHistory = item.history.filter(
    (weeklyTotal) => Number.isFinite(weeklyTotal) && weeklyTotal >= 0,
  );
  const historicalMean =
    validHistory.length > 0
      ? validHistory.reduce((total, weeklyTotal) => total + weeklyTotal, 0) /
        validHistory.length /
        7
      : 0;
  return historicalMean > 0 ? historicalMean : Math.max(0, item.avgDailyConsumption);
}
