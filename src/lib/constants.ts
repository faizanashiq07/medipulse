/** Shared operational thresholds and limits. */
export const CRITICAL_DAYS_THRESHOLD = 3;
export const EXPIRY_CRITICAL_DAYS = 30;
export const EXPIRY_WARNING_DAYS = 90;
export const REDISTRIBUTION_TARGET_DAYS = 14;
export const WEEKLY_TREND_RATE = 0.015;
export const DEFAULT_TREND_RATE = 0.015;
export const PER_TRIP_CAPACITY = 500;
export const SUPPLY_DAYS_TARGET = 30;
export const RISK_ORDER = ["critical", "high", "medium", "low"] as const;
export const RISK_RANK: Record<(typeof RISK_ORDER)[number], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};
export const MAX_INVENTORY_RECORDS = 500;
export const MAX_STORED_JSON_BYTES = 2_000_000;
export const MAX_CHAT_LENGTH = 300;
export const MAX_CHAT_HISTORY = 30;
export const STORAGE_KEY = "medipulse-workspace-v2";
