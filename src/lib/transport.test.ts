import { describe, expect, it } from "vitest";
import { PER_TRIP_CAPACITY } from "./constants";
import { getTransferFeasibility } from "./transport";
import { medicine, today } from "./test-utils";

describe("transport", () => {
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
});
