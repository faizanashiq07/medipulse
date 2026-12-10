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
import { isAppData, isValidInventoryItem, isValidTransfer, parseAppDataJson } from "./validation";
import { answer, sanitiseQuestion } from "./assistant";
import { approveTransfer, rejectTransfer } from "./approval";
import { seedInventory } from "./seed";
import { PER_TRIP_CAPACITY } from "./constants";
import { explainRisk } from "./insights";
import { formatDailyUse, formatDate, formatStockCover, riskLabel } from "./format";
import { addCalendarDays, daysBetween, toDateOnly } from "./dates";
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
    const applied = applyRedistributionTransfer([donor, receiver], recommendation);
    expect(applied?.inventory.find((item) => item.id === "donor")?.currentStock).toBe(160);
  });
  it("combines multiple donors to cover one receiver", () => {
    const donors = [
      medicine({
        id: "donor-one",
        centerId: "donor-one-centre",
        currentStock: 200,
        minStock: 0,
        safetyStock: 50,
        avgDailyConsumption: 1,
        history: [7],
      }),
      medicine({
        id: "donor-two",
        centerId: "donor-two-centre",
        currentStock: 200,
        minStock: 0,
        safetyStock: 50,
        avgDailyConsumption: 1,
        history: [7],
      }),
    ];
    const receiver = medicine({
      id: "receiver",
      centerId: "receiver-centre",
      currentStock: 30,
      minStock: 100,
      safetyStock: 0,
      avgDailyConsumption: 10,
      history: [70],
    });
    const proposals = getRedistributionRecommendations([...donors, receiver], 14, today);
    expect(proposals.filter((proposal) => proposal.to.id === receiver.id)).toHaveLength(2);
    expect(proposals.reduce((total, proposal) => total + proposal.quantity, 0)).toBeGreaterThan(0);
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
    expect(
      getTransferFeasibility(
        medicine({ centerId: "riverside" }),
        medicine({ id: "north", centerId: "northside", currentStock: 1000 }),
        0,
        today,
      ).reason,
    ).toMatch(/positive whole number/i);
    expect(
      getTransferFeasibility(
        medicine({ centerId: "riverside" }),
        medicine({ id: "north", centerId: "northside", currentStock: 1000 }),
        10,
        today,
      ).distanceUnknown,
    ).toBe(false);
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
    expect(
      isValidTransfer({
        id: "transfer",
        itemId: "item",
        itemName: "Medicine",
        fromCenterId: "a",
        fromCenterName: "A",
        toCenterId: "b",
        toCenterName: "B",
        quantity: 1,
        createdAt: today.toISOString(),
        proposedBy: "Alex",
        proposedAt: today.toISOString(),
        status: "proposed",
      }),
    ).toBe(true);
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

describe("insights, assistant and approval", () => {
  it("explains a stock risk with the affected donor and receiver facilities", () => {
    const donor = seedInventory.find((item) => item.id === "medicine x-facility-b");
    const receiver = seedInventory.find((item) => item.id === "medicine x-facility-a");
    expect(donor).toBeDefined();
    expect(receiver).toBeDefined();
    const proposal = getRedistributionRecommendations([donor!, receiver!], 14, new Date())[0];
    expect(proposal).toBeDefined();
    const insight = explainRisk(
      receiver!,
      { risk: "critical", reason: "Current stock is nearly depleted." },
      [proposal],
    );
    expect(insight.cause).toContain("nearly depleted");
    expect(insight.affectedFacilities).toContain("Facility A");
    expect(insight.affectedFacilities).toContain("Facility B");
    expect(insight.recommendedAction).toContain("Facility B");
  });
  it("recognizes the seeded Medicine X stockout and donor scenario", () => {
    const inventory = seedInventory.filter((item) => item.name === "Medicine X");
    const assessments = inventory.map((item) => assessStockout(item, 14, new Date()));
    const proposals = getRedistributionRecommendations(inventory, 14, new Date());
    expect(
      assessments.find((assessment, index) => inventory[index].centerName === "Facility A")
        ?.daysRemaining,
    ).toBe(4);
    const facilityBToA = proposals.find(
      (proposal) =>
        proposal.from.centerName === "Facility B" && proposal.to.centerName === "Facility A",
    );
    expect(facilityBToA).toBeDefined();
    expect(facilityBToA?.distanceUnknown).toBe(false);
    expect(facilityBToA?.distanceKm).toBeGreaterThan(0);
    expect(facilityBToA?.transitDays).toBeGreaterThan(0);
  });
  it("recognizes the seeded Medicine Y shortage at Facility B", () => {
    const inventory = seedInventory.filter((item) => item.name === "Medicine Y");
    const proposals = getRedistributionRecommendations(inventory, 14, new Date());
    expect(proposals.some((proposal) => proposal.to.centerName === "Facility B")).toBe(true);
  });
  it("recognizes the seeded Medicine Z surplus at Facility C", () => {
    const inventory = seedInventory.filter((item) => item.name === "Medicine Z");
    const proposals = getRedistributionRecommendations(inventory, 14, new Date());
    expect(proposals.some((proposal) => proposal.from.centerName === "Facility C")).toBe(true);
  });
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
      (proposal) =>
        proposal.from.centerName === "Facility B" && proposal.to.centerName === "Facility A",
    )?.quantity;
    expect(response).toContain("Facility A");
    expect(response).toContain("Facility B");
    expect(response).toMatch(/days of cover/i);
    expect(proposedQuantity).toBeGreaterThan(0);
    expect(response).toContain(`${proposedQuantity} units`);
  });
  it("routes seeded inventory questions to expiry, procurement, transfer, and scope handling", () => {
    const inventory = seedInventory.filter((item) => item.name === "Medicine X");
    const data = {
      inventory,
      alerts: [],
      transfers: [],
      safetyDays: 14,
      seasonalAdjustment: 8,
    };
    const context = {
      data,
      assessments: new Map(
        inventory.map((item) => [item.id, assessStockout(item, 14, new Date())]),
      ),
      recommendations: getRedistributionRecommendations(inventory, 14, new Date()),
      today: new Date(),
    };
    expect(answer("When does Medicine X at Facility B expire?", context)).toMatch(
      /days to expiry/i,
    );
    expect(answer("How many Medicine X units should Facility A reorder?", context)).toMatch(
      /reorder by/i,
    );
    expect(answer("Can Medicine X be transferred to Facility A?", context)).toMatch(/transfer/i);
    expect(answer("What is the dosage?", context)).toMatch(/not clinical/i);
    expect(answer("What is Medicine Q stock?", context)).toMatch(
      /couldn't find matching inventory/i,
    );
    expect(answer("Hello", context)).toMatch(/stock risk, expiry, procurement/i);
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
    expect(rejectTransfer(transfer, [], "Alex", today)).toBeNull();
    expect(approveTransfer([], transfer, [], "Alex", today).changed).toBe(false);
  });
});
