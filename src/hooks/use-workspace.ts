"use client";

import { useCallback, useSyncExternalStore } from "react";
import { STORAGE_KEY } from "@/lib/constants";
import { parseAppDataJson } from "@/lib/validation";
import { seedAlerts, seedInventory } from "@/lib/seed";
import type { AppData } from "@/lib/types";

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
    const parsed = parseAppDataJson(saved);
    if (!parsed) throw new Error("Saved workspace has an invalid format.");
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
