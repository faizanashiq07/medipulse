import { describe, expect, it } from "vitest";
import { planProcurement } from "./procurement";
import { medicine, today } from "./test-utils";

describe("procurement", () => {
  it("plans procurement with lead time", () => {
    const plan = planProcurement(
      medicine({ supplierLeadTimeDays: 7, currentStock: 10, avgDailyConsumption: 5 }),
      14,
      today,
    );
    expect(plan.leadTimeDays).toBe(7);
    expect(plan.orderQuantity).toBeGreaterThan(0);
  });

  it("keeps zero-consumption procurement routine and date-bounded", () => {
    const plan = planProcurement(
      medicine({
        currentStock: 0,
        minStock: 0,
        safetyStock: 0,
        avgDailyConsumption: 0,
        history: [0],
        supplierLeadTimeDays: 0,
      }),
      14,
      today,
    );
    expect(plan.urgency).toBe("routine");
    expect(plan.orderQuantity).toBe(0);
    expect(plan.reorderByDate).toBe("2027-12-05");
  });

  it("does not count overdue deliveries toward the procurement order", () => {
    const withOverdueDelivery = medicine({
      currentStock: 10,
      minStock: 0,
      safetyStock: 0,
      avgDailyConsumption: 5,
      history: [35],
      incomingQuantity: 500,
      expectedDeliveryDate: "2026-12-01",
    });
    const withoutDelivery = { ...withOverdueDelivery, incomingQuantity: 0 };
    expect(planProcurement(withOverdueDelivery, 14, today).orderQuantity).toBe(
      planProcurement(withoutDelivery, 14, today).orderQuantity,
    );
  });
});
