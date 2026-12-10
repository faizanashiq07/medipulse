import { describe, expect, it } from "vitest";
import { getAverageDailyConsumption, assessStockout } from "./stockout";
import { medicine, today } from "./test-utils";

describe("stockout", () => {
  it("calculates daily consumption from weekly history", () => {
    expect(getAverageDailyConsumption(medicine({ history: [70, 140, 210] }))).toBe(20);
  });

  it("flags stockout before scheduled delivery", () => {
    const result = assessStockout(medicine({ expectedDeliveryDate: "2026-12-25" }), 14, today);
    expect(result.risk).toBe("high");
    expect(result.daysRemaining).toBe(10);
  });

  it("classifies imminent stockout as critical", () => {
    expect(assessStockout(medicine({ currentStock: 20 }), 14, today).risk).toBe("critical");
  });

  it("does not count overdue incoming supply", () => {
    const result = assessStockout(
      medicine({ expectedDeliveryDate: "2026-12-01", incomingQuantity: 200 }),
      14,
      today,
    );
    expect(result.deliveryOverdue).toBe(true);
    expect(result.projectedAtDelivery).toBeNull();
  });

  it("accounts for on-time incoming supply", () => {
    const result = assessStockout(
      medicine({ currentStock: 500, expectedDeliveryDate: "2026-12-10", incomingQuantity: 200 }),
      14,
      today,
    );
    expect(result.projectedAtDelivery).toBe(650);
  });

  it("distinguishes zero stock from estimate", () => {
    const result = assessStockout(medicine({ currentStock: 0 }), 14, today);
    expect(result.confirmedShortage).toBe(true);
  });
});
