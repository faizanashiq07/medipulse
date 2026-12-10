import type { InventoryItem, TransferRecord } from "./types";

export const today = new Date("2026-12-05T00:00:00.000Z");

export function medicine(overrides: Partial<InventoryItem> = {}): InventoryItem {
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

export function transfer(overrides: Partial<TransferRecord> = {}): TransferRecord {
  return {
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
    ...overrides,
  };
}
