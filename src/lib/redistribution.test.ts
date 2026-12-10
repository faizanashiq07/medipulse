import { describe, expect, it } from "vitest";
import {
  applyRedistributionTransfer,
  assessStockout,
  getRedistributionRecommendations,
} from "./stockout";
import { getTransferFeasibility } from "./transport";
import { seedInventory } from "./seed";
import { medicine, today } from "./test-utils";

describe("redistribution", () => {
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

  it("proposes the seeded Facility B to Facility A route with known distance and transit", () => {
    const inventory = seedInventory.filter((item) => item.name === "Medicine X");
    const facilityA = inventory.find((item) => item.centerId === "facility-a")!;
    const facilityB = inventory.find((item) => item.centerId === "facility-b")!;
    const facilityC = inventory.find((item) => item.centerId === "facility-c")!;
    const recommendation = getRedistributionRecommendations(inventory, 14, new Date()).find(
      (proposal) => proposal.from.id === facilityB.id && proposal.to.id === facilityA.id,
    );

    expect(assessStockout(facilityA, 14, new Date()).daysRemaining).toBe(4);
    expect(recommendation).toBeDefined();
    expect(recommendation?.distanceUnknown).toBe(false);
    expect(recommendation?.distanceKm).toBeGreaterThanOrEqual(8);
    expect(recommendation?.distanceKm).toBeLessThanOrEqual(40);
    expect(recommendation?.transitDays).toBe(1);
    expect(getTransferFeasibility(facilityC, facilityA, 1, new Date()).transitDays).toBe(2);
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
});
