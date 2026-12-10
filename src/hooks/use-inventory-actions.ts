"use client";

import { useCallback, useState } from "react";
import type { AlertStatus, AppData, InventoryItem } from "@/lib/types";

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function useInventoryActions(
  setData: (update: AppData | ((previous: AppData) => AppData)) => void,
  setToast: (message: string) => void,
) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const openForm = useCallback((item?: InventoryItem) => {
    setEditingItem(item ?? null);
    setFormOpen(true);
  }, []);
  const saveItem = useCallback(
    (item: InventoryItem) => {
      setData((previousData) => {
        const exists = previousData.inventory.some((entry) => entry.id === item.id);
        return {
          ...previousData,
          inventory: exists
            ? previousData.inventory.map((entry) => (entry.id === item.id ? item : entry))
            : [item, ...previousData.inventory],
        };
      });
      setFormOpen(false);
      setToast("Medicine record saved.");
    },
    [setData, setToast],
  );
  const deleteItem = useCallback(
    (item: InventoryItem) => {
      if (!window.confirm(`Delete ${item.name} at ${item.centerName}? This cannot be undone.`))
        return;
      setData((previousData) => ({
        ...previousData,
        inventory: previousData.inventory.filter((entry) => entry.id !== item.id),
        alerts: previousData.alerts.filter((entry) => entry.itemId !== item.id),
      }));
      setToast(`${item.name} was removed from inventory.`);
    },
    [setData, setToast],
  );
  const updateAlert = useCallback(
    (itemId: string, status: AlertStatus) => {
      setData((previousData) => {
        const existing = previousData.alerts.find((entry) => entry.itemId === itemId);
        const updated = existing
          ? { ...existing, status }
          : {
              id: createId("alert"),
              itemId,
              status,
              createdAt: new Date().toISOString().slice(0, 10),
            };
        return {
          ...previousData,
          alerts: existing
            ? previousData.alerts.map((entry) => (entry.itemId === itemId ? updated : entry))
            : [updated, ...previousData.alerts],
        };
      });
      setToast(status === "resolved" ? "Alert marked as resolved." : "Alert acknowledged.");
    },
    [setData, setToast],
  );

  return { formOpen, setFormOpen, editingItem, openForm, saveItem, deleteItem, updateAlert };
}
