"use client";

import { useCallback, useSyncExternalStore } from "react";
import { STORAGE_KEY } from "@/lib/constants";
import { seedAlerts, seedInventory } from "@/lib/seed";
import type { AlertRecord, AppData, InventoryItem, TransferRecord } from "@/lib/types";

const initialData: AppData = {
  inventory: seedInventory,
  alerts: seedAlerts,
  transfers: [],
  safetyDays: 14,
  seasonalAdjustment: 8,
};

type Snapshot = { data: AppData; error: string };
const serverSnapshot: Snapshot = { data: initialData, error: "" };
let snapshot = serverSnapshot;
let loaded = false;
const listeners = new Set<() => void>();

function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<AppData>;
  const isNonNegative = (entry: unknown): entry is number =>
    typeof entry === "number" && Number.isFinite(entry) && entry >= 0;
  const isInventoryItem = (entry: unknown): entry is InventoryItem => {
    if (!entry || typeof entry !== "object") return false;
    const item = entry as Partial<InventoryItem>;
    return (
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.genericName === "string" &&
      typeof item.category === "string" &&
      typeof item.strength === "string" &&
      typeof item.batch === "string" &&
      typeof item.expiryDate === "string" &&
      !Number.isNaN(Date.parse(item.expiryDate)) &&
      typeof item.centerId === "string" &&
      typeof item.centerName === "string" &&
      isNonNegative(item.currentStock) &&
      isNonNegative(item.minStock) &&
      isNonNegative(item.safetyStock) &&
      isNonNegative(item.avgDailyConsumption) &&
      typeof item.supplier === "string" &&
      isNonNegative(item.supplierLeadTimeDays) &&
      (item.expectedDeliveryDate === null ||
        (typeof item.expectedDeliveryDate === "string" &&
          !Number.isNaN(Date.parse(item.expectedDeliveryDate)))) &&
      isNonNegative(item.incomingQuantity) &&
      Array.isArray(item.history) &&
      item.history.every(isNonNegative)
    );
  };
  const isAlert = (entry: unknown): entry is AlertRecord => {
    if (!entry || typeof entry !== "object") return false;
    const alert = entry as Partial<AlertRecord>;
    return (
      typeof alert.id === "string" &&
      typeof alert.itemId === "string" &&
      ["open", "acknowledged", "resolved"].includes(alert.status ?? "") &&
      typeof alert.createdAt === "string"
    );
  };
  const isTransfer = (entry: unknown): entry is TransferRecord => {
    if (!entry || typeof entry !== "object") return false;
    const transfer = entry as Partial<TransferRecord>;
    return (
      typeof transfer.id === "string" &&
      typeof transfer.itemId === "string" &&
      typeof transfer.fromCenterId === "string" &&
      typeof transfer.toCenterId === "string" &&
      isNonNegative(transfer.quantity) &&
      typeof transfer.createdAt === "string" &&
      ["proposed", "approved", "rejected"].includes(transfer.status ?? "")
    );
  };
  return (
    Array.isArray(data.inventory) &&
    data.inventory.every(isInventoryItem) &&
    Array.isArray(data.alerts) &&
    data.alerts.every(isAlert) &&
    Array.isArray(data.transfers) &&
    data.transfers.every(isTransfer) &&
    typeof data.safetyDays === "number" &&
    data.safetyDays >= 1 &&
    typeof data.seasonalAdjustment === "number" &&
    data.seasonalAdjustment >= -25 &&
    data.seasonalAdjustment <= 35
  );
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function loadFromBrowser(): void {
  if (typeof window === "undefined" || loaded) return;
  loaded = true;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      snapshot = serverSnapshot;
      return;
    }
    const parsed: unknown = JSON.parse(saved);
    if (!isAppData(parsed)) throw new Error("Saved workspace has an invalid format.");
    snapshot = { data: parsed, error: "" };
  } catch (error) {
    snapshot = {
      data: initialData,
      error:
        error instanceof Error
          ? `Saved data could not be loaded: ${error.message}`
          : "Saved data could not be loaded.",
    };
  }
}

function getSnapshot(): Snapshot {
  loadFromBrowser();
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined" && listeners.size === 1) {
    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      loaded = false;
      loadFromBrowser();
      notify();
    });
  }
  return () => listeners.delete(listener);
}

/** Provides cross-tab workspace state with local persistence. */
export function useWorkspace() {
  const current = useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot);
  const setData = useCallback((update: AppData | ((previous: AppData) => AppData)) => {
    const next = typeof update === "function" ? update(snapshot.data) : update;
    snapshot = { data: next, error: "" };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      snapshot = {
        data: next,
        error:
          error instanceof Error
            ? `Changes are not being saved on this device: ${error.message}`
            : "Changes are not being saved on this device.",
      };
    }
    loaded = true;
    notify();
  }, []);
  const setStorageError = useCallback((error: string) => {
    snapshot = { ...snapshot, error };
    notify();
  }, []);
  return { data: current.data, setData, storageError: current.error, setStorageError };
}
