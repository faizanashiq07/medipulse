import type { RiskLevel } from "./types";

/** Formats a date for display. Time complexity: O(1). */
export function formatDate(value: string | Date | null): string {
  if (!value) return "Not scheduled";
  const date =
    value instanceof Date ? value : new Date(value.includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    date,
  );
}

/** Capitalizes a risk label. Time complexity: O(1). */
export function riskLabel(risk: RiskLevel): string {
  return risk.charAt(0).toUpperCase() + risk.slice(1);
}

/** Formats stock cover. Time complexity: O(1). */
export function formatStockCover(days: number): string {
  if (days === Number.POSITIVE_INFINITY) return "No recent use";
  if (days < 1) return "<1 day";
  return `${days.toFixed(1)} days`;
}

/** Formats units per day. Time complexity: O(1). */
export function formatDailyUse(units: number): string {
  return Number(units.toFixed(1)).toLocaleString("en");
}
