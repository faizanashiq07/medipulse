import { describe, expect, it } from "vitest";
import { answer, sanitiseQuestion } from "./assistant";
import { explainRisk } from "./insights";
import { assessStockout, getRedistributionRecommendations } from "./stockout";
import { seedInventory } from "./seed";

describe("assistant", () => {
  it("explains a stock risk with the affected donor and receiver facilities", () => {
    const donor = seedInventory.find((item) => item.id === "medicine x-facility-b")!;
    const receiver = seedInventory.find((item) => item.id === "medicine x-facility-a")!;
    const proposal = getRedistributionRecommendations([donor, receiver], 14, new Date())[0];
    expect(proposal).toBeDefined();
    const insight = explainRisk(
      receiver,
      { risk: "critical", reason: "Current stock is nearly depleted." },
      [proposal],
    );
    expect(insight.cause).toContain("nearly depleted");
    expect(insight.affectedFacilities).toContain("Facility A");
    expect(insight.affectedFacilities).toContain("Facility B");
    expect(insight.recommendedAction).toContain("Facility B");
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
});
