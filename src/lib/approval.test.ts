import { describe, expect, it } from "vitest";
import { approveTransfer, rejectTransfer } from "./approval";
import { medicine, today, transfer } from "./test-utils";

describe("approval", () => {
  it("changes balances only once after approval", () => {
    const donor = medicine({ id: "donor", centerId: "from", genericName: "x", currentStock: 100 });
    const receiver = medicine({
      id: "receiver",
      centerId: "to",
      genericName: "x",
      currentStock: 5,
    });
    const proposal = transfer({
      itemId: "receiver",
      fromCenterId: "from",
      toCenterId: "to",
      quantity: 10,
    });
    const first = approveTransfer([donor, receiver], proposal, [proposal], "Alex", today);
    expect(first.changed).toBe(true);
    expect(first.inventory.find((item) => item.id === "receiver")?.currentStock).toBe(15);
    expect(
      approveTransfer(
        first.inventory,
        { ...proposal, status: "approved" },
        [first.transfer!],
        "Alex",
        today,
      ).changed,
    ).toBe(false);
  });

  it("rejects without changing balances", () => {
    const proposal = transfer({
      id: "t",
      itemId: "i",
      itemName: "X",
      fromCenterId: "a",
      fromCenterName: "A",
      toCenterId: "b",
      toCenterName: "B",
      quantity: 5,
    });
    expect(rejectTransfer(proposal, [proposal], "Alex", today)?.status).toBe("rejected");
    expect(rejectTransfer(proposal, [], "Alex", today)).toBeNull();
    expect(approveTransfer([], proposal, [], "Alex", today).changed).toBe(false);
  });
});
