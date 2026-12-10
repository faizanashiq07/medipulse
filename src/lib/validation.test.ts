import { describe, expect, it } from "vitest";
import { addCalendarDays, daysBetween, toDateOnly } from "./dates";
import { formatDailyUse, formatDate, formatStockCover, riskLabel } from "./format";
import { isAppData, isValidInventoryItem, isValidTransfer, parseAppDataJson } from "./validation";
import { medicine, today, transfer } from "./test-utils";

describe("validation and formatting", () => {
  it("validates app data and rejects oversized JSON", () => {
    expect(
      isAppData({
        inventory: [],
        alerts: [],
        transfers: [],
        safetyDays: 14,
        seasonalAdjustment: 8,
      }),
    ).toBe(true);
    expect(parseAppDataJson("x".repeat(2_000_001))).toBeNull();
  });

  it("uses shared calendar-day helpers across date boundaries", () => {
    const tomorrow = addCalendarDays(today, 1);
    expect(daysBetween(today, tomorrow)).toBe(1);
    expect(daysBetween(tomorrow, today)).toBe(-1);
    expect(toDateOnly(tomorrow)).toBe("2026-12-06");
  });

  it("formats dates, stock cover, daily use, and risk labels", () => {
    expect(formatDate(null)).toBe("Not scheduled");
    expect(formatDate("not-a-date")).toBe("Date unavailable");
    expect(formatDate("2026-12-05")).toContain("Dec");
    expect(formatStockCover(Number.POSITIVE_INFINITY)).toBe("No recent use");
    expect(formatStockCover(0.5)).toBe("<1 day");
    expect(formatStockCover(4)).toContain("4.0");
    expect(formatDailyUse(2.345)).toBe("2.3");
    expect(riskLabel("critical")).toBe("Critical");
  });

  it("rejects malformed inventory records and transfer data", () => {
    const validItem = medicine();
    expect(isValidInventoryItem(validItem)).toBe(true);
    expect(isValidInventoryItem(null)).toBe(false);
    expect(isValidInventoryItem({ ...validItem, name: " " })).toBe(false);
    expect(isValidInventoryItem({ ...validItem, currentStock: Number.NaN })).toBe(false);
    expect(isValidInventoryItem({ ...validItem, currentStock: 1.5 })).toBe(false);
    expect(isValidInventoryItem({ ...validItem, expiryDate: "bad-date" })).toBe(false);
    expect(isValidInventoryItem({ ...validItem, expectedDeliveryDate: 42 })).toBe(false);
    expect(isValidInventoryItem({ ...validItem, expectedDeliveryDate: "bad-date" })).toBe(false);
    expect(isValidInventoryItem({ ...validItem, history: [Number.POSITIVE_INFINITY] })).toBe(false);
    expect(isValidTransfer(null)).toBe(false);
    expect(isValidTransfer(transfer({ createdAt: today.toISOString() }))).toBe(true);
  });

  it("rejects invalid workspace bounds and malformed JSON", () => {
    const validData = {
      inventory: [medicine()],
      alerts: [],
      transfers: [],
      safetyDays: 14,
      seasonalAdjustment: 8,
    };
    expect(isAppData(null)).toBe(false);
    expect(isAppData({ ...validData, safetyDays: 0 })).toBe(false);
    expect(isAppData({ ...validData, seasonalAdjustment: 36 })).toBe(false);
    expect(isAppData({ ...validData, alerts: [{ id: "bad" }] })).toBe(false);
    expect(isAppData({ ...validData, transfers: [{ id: "bad" }] })).toBe(false);
    expect(parseAppDataJson(JSON.stringify(validData))).toEqual(validData);
    expect(parseAppDataJson("{")).toBeNull();
  });
});
