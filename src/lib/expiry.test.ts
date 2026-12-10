import { describe, expect, it } from "vitest";
import { assessExpiry } from "./expiry";
import { medicine, today } from "./test-utils";

describe("expiry", () => {
  it("assesses expired and at-risk stock", () => {
    const expired = assessExpiry(
      medicine({ currentStock: 100, avgDailyConsumption: 2, expiryDate: "2026-12-01" }),
      today,
    );
    expect(expired.status).toBe("expired");
    expect(expired.expired).toBe(true);
    expect(expired.daysToExpiry).toBe(0);
    expect(
      assessExpiry(
        medicine({
          currentStock: 100,
          avgDailyConsumption: 1,
          history: [7],
          expiryDate: "2026-12-20",
        }),
        today,
      ).atRiskUnits,
    ).toBeGreaterThan(0);
  });
});
