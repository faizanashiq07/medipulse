import { PER_TRIP_CAPACITY } from "./constants";
import type { InventoryItem } from "./types";

export type FacilityCoordinates = { lat: number; lng: number };
export type TransferFeasibility = {
  distanceKm: number;
  transitDays: number;
  feasible: boolean;
  reason: string;
};

export const FACILITY_COORDINATES: Record<string, FacilityCoordinates> = {
  riverside: { lat: 24.8607, lng: 67.0011 },
  northside: { lat: 24.9218, lng: 67.0944 },
  lakeside: { lat: 24.7886, lng: 67.0452 },
  hillview: { lat: 24.9453, lng: 66.9461 },
  "facility-a": { lat: 24.8607, lng: 67.0011 },
  "facility-b": { lat: 24.9218, lng: 67.0944 },
  "facility-c": { lat: 24.7886, lng: 67.0452 },
};

/** Calculates straight-line Haversine distance. Time complexity: O(1). */
export function getDistanceKm(fromId: string, toId: string): number {
  const from = FACILITY_COORDINATES[fromId];
  const to = FACILITY_COORDINATES[toId];
  if (!from || !to) return 25;
  if (fromId === toId) return 0;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latDelta = toRadians(to.lat - from.lat);
  const lngDelta = toRadians(to.lng - from.lng);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(lngDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Checks transport, expiry, cover, and per-trip quantity constraints. Time complexity: O(1). */
export function getTransferFeasibility(
  from: InventoryItem,
  to: InventoryItem,
  quantity: number,
  today = new Date(),
): TransferFeasibility {
  const distanceKm = getDistanceKm(from.centerId, to.centerId);
  const transitDays = distanceKm < 20 ? 1 : distanceKm < 60 ? 2 : 3;
  if (from.centerId === to.centerId) {
    return { distanceKm, transitDays: 0, feasible: false, reason: "A transfer must cross centres." };
  }
  if (quantity > PER_TRIP_CAPACITY) {
    return { distanceKm, transitDays, feasible: false, reason: `Quantity exceeds the ${PER_TRIP_CAPACITY}-unit per-trip capacity.` };
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { distanceKm, transitDays, feasible: false, reason: "Quantity must be a positive whole number." };
  }
  const expiry = new Date(`${from.expiryDate}T00:00:00`);
  const expiryDays = Math.ceil((expiry.getTime() - today.getTime()) / 86_400_000);
  if (expiryDays <= transitDays) {
    return { distanceKm, transitDays, feasible: false, reason: "The donor batch would expire before or during transit." };
  }
  const receiverCoverDays = to.avgDailyConsumption > 0
    ? (to.currentStock + quantity) / to.avgDailyConsumption
    : Number.POSITIVE_INFINITY;
  if (receiverCoverDays < transitDays) {
    return { distanceKm, transitDays, feasible: false, reason: "Transit is not faster than the receiver's remaining cover." };
  }
  return { distanceKm: Math.round(distanceKm), transitDays, feasible: true, reason: "Donor expiry, receiver cover, and transport capacity are compatible." };
}
