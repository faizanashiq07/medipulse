import { MAX_INVENTORY_RECORDS, MAX_STORED_JSON_BYTES } from "./constants";
import type { AppData, InventoryItem, TransferRecord } from "./types";

const LIMITS = {
  name: 120,
  genericName: 120,
  category: 80,
  strength: 60,
  batch: 80,
  supplier: 120,
  centerName: 120,
  centerId: 80,
  id: 100,
  maxStock: 1_000_000,
  maxConsumption: 100_000,
  maxLeadTime: 365,
};

/** Validates a medicine inventory record. Time complexity: O(h) where h is history length. */
export function isValidInventoryItem(value: unknown): value is InventoryItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<InventoryItem>;
  const text = (entry: unknown, max: number): entry is string =>
    typeof entry === "string" && entry.trim().length > 0 && entry.length <= max;
  const number = (entry: unknown, max: number): entry is number =>
    typeof entry === "number" && Number.isFinite(entry) && entry >= 0 && entry <= max;
  if (
    !text(item.id, LIMITS.id) ||
    !text(item.name, LIMITS.name) ||
    !text(item.genericName, LIMITS.genericName) ||
    !text(item.category, LIMITS.category) ||
    !text(item.strength, LIMITS.strength) ||
    !text(item.batch, LIMITS.batch) ||
    !text(item.centerId, LIMITS.centerId) ||
    !text(item.centerName, LIMITS.centerName) ||
    !text(item.supplier, LIMITS.supplier)
  )
    return false;
  if (
    !number(item.currentStock, LIMITS.maxStock) ||
    !number(item.minStock, LIMITS.maxStock) ||
    !number(item.safetyStock, LIMITS.maxStock) ||
    !number(item.incomingQuantity, LIMITS.maxStock) ||
    !number(item.avgDailyConsumption, LIMITS.maxConsumption) ||
    !number(item.supplierLeadTimeDays, LIMITS.maxLeadTime)
  )
    return false;
  if (
    !Number.isInteger(item.currentStock) ||
    !Number.isInteger(item.minStock) ||
    !Number.isInteger(item.safetyStock) ||
    !Number.isInteger(item.incomingQuantity)
  )
    return false;
  const expiryYear = Number(item.expiryDate?.slice(0, 4));
  const expiryDate = item.expiryDate ? new Date(`${item.expiryDate}T00:00:00`) : null;
  if (
    !expiryDate ||
    Number.isNaN(expiryDate.getTime()) ||
    expiryYear < 2000 ||
    expiryYear > new Date().getFullYear() + 15
  )
    return false;
  if (item.expectedDeliveryDate !== null) {
    if (typeof item.expectedDeliveryDate !== "string") return false;
    const deliveryDate = new Date(`${item.expectedDeliveryDate}T00:00:00`);
    if (Number.isNaN(deliveryDate.getTime())) return false;
  }
  return (
    Array.isArray(item.history) &&
    item.history.length <= 365 &&
    item.history.every((entry) => number(entry, LIMITS.maxConsumption * 7))
  );
}

/** Validates the complete persisted workspace. Time complexity: O(n + h). */
export function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<AppData>;
  if (!Array.isArray(data.inventory) || data.inventory.length > MAX_INVENTORY_RECORDS) return false;
  if (!data.inventory.every(isValidInventoryItem)) return false;
  if (
    !Array.isArray(data.alerts) ||
    !data.alerts.every(
      (alert) =>
        alert &&
        typeof alert.id === "string" &&
        typeof alert.itemId === "string" &&
        ["open", "acknowledged", "resolved"].includes(alert.status) &&
        typeof alert.createdAt === "string",
    )
  )
    return false;
  if (!Array.isArray(data.transfers) || !data.transfers.every(isValidTransfer)) return false;
  return (
    typeof data.safetyDays === "number" &&
    data.safetyDays >= 1 &&
    data.safetyDays <= 365 &&
    typeof data.seasonalAdjustment === "number" &&
    data.seasonalAdjustment >= -25 &&
    data.seasonalAdjustment <= 35
  );
}

/** Validates a transfer record. Time complexity: O(1). */
export function isValidTransfer(value: unknown): value is TransferRecord {
  if (!value || typeof value !== "object") return false;
  const transfer = value as Partial<TransferRecord>;
  return (
    typeof transfer.id === "string" &&
    typeof transfer.itemId === "string" &&
    typeof transfer.itemName === "string" &&
    typeof transfer.fromCenterId === "string" &&
    typeof transfer.fromCenterName === "string" &&
    typeof transfer.toCenterId === "string" &&
    typeof transfer.toCenterName === "string" &&
    typeof transfer.quantity === "number" &&
    Number.isInteger(transfer.quantity) &&
    transfer.quantity > 0 &&
    transfer.quantity <= LIMITS.maxStock &&
    typeof transfer.createdAt === "string" &&
    typeof transfer.proposedBy === "string" &&
    typeof transfer.proposedAt === "string" &&
    ["proposed", "approved", "rejected"].includes(transfer.status ?? "")
  );
}

/** Parses and size-checks persisted JSON. Time complexity: O(n). */
export function parseAppDataJson(json: string): AppData | null {
  if (json.length > MAX_STORED_JSON_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    return isAppData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
