import { describe, expect, it } from "vitest";
import {
  assessStockout,
  applyRedistributionTransfer,
  getAverageDailyConsumption,
  getRedistributionRecommendations,
} from "./stockout";
import { assessExpiry } from "./expiry";
import { getTransferFeasibility } from "./transport";
import { planProcurement } from "./procurement";
import { isAppData, parseAppDataJson } from "./validation";
import { answer, sanitiseQuestion } from "./assistant";
import { approveTransfer, rejectTransfer } from "./approval";
import { seedInventory } from "./seed";
import { PER_TRIP_CAPACITY } from "./constants";
import type { InventoryItem, TransferRecord } from "./types";

const today = new Date("2026-12-05T00:00:00.000Z");

function medicine(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: "medicine-1",
    name: "Example medicine",
    genericName: "example",
    category: "Antibiotic",
    strength: "250 mg",
    batch: "EX-001",
    expiryDate: "2027-12-01",
    centerId: "centre-a",
    centerName: "Centre A",
    currentStock: 100,
    minStock: 50,
    safetyStock: 40,
    avgDailyConsumption: 10,
    supplier: "Example supplier",
    supplierLeadTimeDays: 7,
    expectedDeliveryDate: null,
    incomingQuantity: 0,
    history: [70],
    ...overrides,
  };
}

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
  it("preserves donor reserve", () => {
    const donor = medicine({
      id: "donor",
      centerId: "donor-centre",
      currentStock: 170,
      minStock: 120,
      safetyStock: 160,
      avgDailyConsumption: 5,
      history: [35],
    });
    const receiver = medicine({
      id: "receiver",
      centerId: "receiver-centre",
      currentStock: 15,
      avgDailyConsumption: 5,
      history: [35],
    });
    const [recommendation] = getRedistributionRecommendations([donor, receiver], 14, today);
    expect(recommendation).toBeDefined();
    expect(recommendation.quantity).toBeLessThanOrEqual(10);
    const applied = applyRedistributionTransfer([donor, receiver], recommendation.id, 14, today);
    expect(applied?.inventory.find((item) => item.id === "donor")?.currentStock).toBe(160);
  });
});

describe("expiry, transport, procurement and validation", () => {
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
  it("rejects same-centre and missing-safe-distance transfers", () => {
    const item = medicine();
    expect(getTransferFeasibility(item, item, 10, today).feasible).toBe(false);
  });
  it("uses receiver stock before the proposed transfer to check transit cover", () => {
    const donor = medicine({ centerId: "unknown-donor", expiryDate: "2027-12-01" });
    const receiver = medicine({
      id: "receiver",
      centerId: "unknown-receiver",
      currentStock: 0,
      avgDailyConsumption: 5,
      history: [35],
    });
    const result = getTransferFeasibility(donor, receiver, 100, today);
    expect(result.feasible).toBe(false);
    expect(result.reason).toMatch(/current stock cover/i);
  });
  it("splits over-capacity quantities into feasible trips and marks unknown distance", () => {
    const donor = medicine({ centerId: "unknown-donor", expiryDate: "2027-12-01" });
    const receiver = medicine({
      id: "receiver",
      centerId: "unknown-receiver",
      currentStock: 1000,
      avgDailyConsumption: 5,
      history: [35],
    });
    const result = getTransferFeasibility(donor, receiver, PER_TRIP_CAPACITY + 1, today);
    expect(result.feasible).toBe(true);
    expect(result.tripsRequired).toBe(2);
    expect(result.distanceUnknown).toBe(true);
    expect(result.reason).toMatch(/25 km assumed/i);
  });
  it("rejects a donor batch that expires during transit", () => {
    const donor = medicine({ centerId: "unknown-donor", expiryDate: "2026-12-06" });
    const receiver = medicine({
      id: "receiver",
      centerId: "unknown-receiver",
      currentStock: 1000,
    });
    const result = getTransferFeasibility(donor, receiver, 10, today);
    expect(result.feasible).toBe(false);
    expect(result.reason).toMatch(/expire before or during transit/i);
  });
  it("plans procurement with lead time", () => {
    const plan = planProcurement(
      medicine({ supplierLeadTimeDays: 7, currentStock: 10, avgDailyConsumption: 5 }),
      14,
      today,
    );
    expect(plan.leadTimeDays).toBe(7);
    expect(plan.orderQuantity).toBeGreaterThan(0);
  });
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
});

describe("insights, assistant and approval", () => {
  it("answers the seeded Medicine X question using stockout and transfer data", () => {
    const inventory = seedInventory.filter((item) => item.name === "Medicine X");
    const data = {
      inventory,
      alerts: [],
      transfers: [],
      safetyDays: 14,
      seasonalAdjustment: 8,
    };
    const recommendations = getRedistributionRecommendations(inventory, 14, new Date());
    const context = {
      data,
      assessments: new Map(
        inventory.map((item) => [item.id, assessStockout(item, 14, new Date())]),
      ),
      recommendations,
      today: new Date(),
    };
    const response = answer(
      "Facility A may run out of Medicine X; Facility B has surplus that may expire",
      context,
    );
    const proposedQuantity = recommendations.find(
      (proposal) => proposal.from.centerName === "Facility B" && proposal.to.centerName === "Facility A",
    )?.quantity;
    expect(response).toContain("Facility A");
    expect(response).toContain("Facility B");
    expect(response).toMatch(/days of cover/i);
    expect(proposedQuantity).toBeGreaterThan(0);
    expect(response).toContain(`${proposedQuantity} units`);
  });
  it("sanitises assistant input", () => {
    expect(sanitiseQuestion("  hello\u0000  ")).toBe("hello");
  });
  it("changes balances only once after approval", () => {
    const donor = medicine({ id: "donor", centerId: "from", genericName: "x", currentStock: 100 });
    const receiver = medicine({
      id: "receiver",
      centerId: "to",
      genericName: "x",
      currentStock: 5,
    });
    const transfer: TransferRecord = {
      id: "transfer-1",
      itemId: "receiver",
      itemName: "Example medicine",
      fromCenterId: "from",
      fromCenterName: "From",
      toCenterId: "to",
      toCenterName: "To",
      quantity: 10,
      createdAt: today.toISOString(),
      status: "proposed",
      proposedBy: "Alex",
      proposedAt: today.toISOString(),
      decidedBy: null,
      decidedAt: null,
    };
    const first = approveTransfer([donor, receiver], transfer, [transfer], "Alex", today);
    expect(first.changed).toBe(true);
    expect(first.inventory.find((item) => item.id === "receiver")?.currentStock).toBe(15);
    expect(
      approveTransfer(
        first.inventory,
        { ...transfer, status: "approved" },
        [first.transfer!],
        "Alex",
        today,
      ).changed,
    ).toBe(false);
  });
  it("rejects without changing balances", () => {
    const transfer: TransferRecord = {
      id: "t",
      itemId: "i",
      itemName: "X",
      fromCenterId: "a",
      fromCenterName: "A",
      toCenterId: "b",
      toCenterName: "B",
      quantity: 5,
      createdAt: today.toISOString(),
      status: "proposed",
      proposedBy: "Alex",
      proposedAt: today.toISOString(),
      decidedBy: null,
      decidedAt: null,
    };
    expect(rejectTransfer(transfer, [transfer], "Alex", today)?.status).toBe("rejected");
  });
});
