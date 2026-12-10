import type { InventoryItem, TransferRecord } from "./types";

export type ApprovalResult = {
  inventory: InventoryItem[];
  transfer: TransferRecord | null;
  changed: boolean;
};

/** Approves a proposed transfer exactly once and mutates balances only on approval. Time complexity: O(n). */
export function approveTransfer(
  inventory: InventoryItem[],
  transfer: TransferRecord,
  transfers: TransferRecord[],
  actor: string,
  now = new Date(),
): ApprovalResult {
  const existing = transfers.find((entry) => entry.id === transfer.id);
  if (!existing || existing.status !== "proposed") {
    return { inventory, transfer: existing ?? null, changed: false };
  }
  const quantity = existing.quantity;
  const receiver = inventory.find(
    (item) => item.centerId === existing.toCenterId && item.id === existing.itemId,
  );
  const donor = receiver
    ? inventory.find(
        (item) =>
          item.centerId === existing.fromCenterId &&
          item.genericName === receiver.genericName &&
          item.strength === receiver.strength,
      )
    : undefined;
  if (!donor || !receiver || donor.currentStock < quantity) {
    return { inventory, transfer: existing, changed: false };
  }
  const approved: TransferRecord = {
    ...existing,
    status: "approved",
    decidedBy: actor,
    decidedAt: now.toISOString(),
  };
  return {
    inventory: inventory.map((item) => {
      if (item.id === donor.id) return { ...item, currentStock: item.currentStock - quantity };
      if (item.id === receiver.id) return { ...item, currentStock: item.currentStock + quantity };
      return item;
    }),
    transfer: approved,
    changed: true,
  };
}

/** Rejects a proposal without changing stock balances. Time complexity: O(n). */
export function rejectTransfer(
  transfer: TransferRecord,
  transfers: TransferRecord[],
  actor: string,
  now = new Date(),
): TransferRecord | null {
  const existing = transfers.find((entry) => entry.id === transfer.id);
  if (!existing || existing.status !== "proposed") return existing ?? null;
  return {
    ...existing,
    status: "rejected",
    decidedBy: actor,
    decidedAt: now.toISOString(),
  };
}
