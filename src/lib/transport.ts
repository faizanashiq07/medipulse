import { PER_TRIP_CAPACITY } from "./constants";
import { daysBetween } from "./dates";
import { FACILITY_COORDINATES, type FacilityCoordinates } from "./facilities";
import { getAverageDailyConsumption } from "./consumption";
import type { InventoryItem } from "./types";

const ASSUMED_DISTANCE_KM = 25;

export type TransferFeasibility = {
  distanceKm: number;
  distanceUnknown: boolean;
  transitDays: number;
  tripsRequired: number;
  feasible: boolean;
  reason: string;
};

type DistanceEstimate = { distanceKm: number; distanceUnknown: boolean };

function haversineDistance(from: FacilityCoordinates, to: FacilityCoordinates): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latDelta = toRadians(to.lat - from.lat);
  const lngDelta = toRadians(to.lng - from.lng);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(lngDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Estimates Haversine distance, explicitly marking the fallback when coordinates are missing. */
export function getDistanceKm(fromId: string, toId: string): DistanceEstimate {
  if (fromId === toId) return { distanceKm: 0, distanceUnknown: false };
  const from = FACILITY_COORDINATES[fromId];
  const to = FACILITY_COORDINATES[toId];
  if (!from || !to) return { distanceKm: ASSUMED_DISTANCE_KM, distanceUnknown: true };
  return { distanceKm: Math.round(haversineDistance(from, to)), distanceUnknown: false };
}

/** Checks transport, expiry, and pre-transfer receiver cover. Time complexity: O(1). */
export function getTransferFeasibility(
  from: InventoryItem,
  to: InventoryItem,
  quantity: number,
  today = new Date(),
): TransferFeasibility {
  const distance = getDistanceKm(from.centerId, to.centerId);
  const transitDays = distance.distanceKm < 20 ? 1 : distance.distanceKm < 60 ? 2 : 3;
  const tripsRequired =
    Number.isInteger(quantity) && quantity > 0 ? Math.ceil(quantity / PER_TRIP_CAPACITY) : 0;
  const distanceNote = distance.distanceUnknown
    ? ` Distance unknown; ${ASSUMED_DISTANCE_KM} km assumed.`
    : "";
  const result = (feasible: boolean, reason: string): TransferFeasibility => ({
    ...distance,
    transitDays: from.centerId === to.centerId ? 0 : transitDays,
    tripsRequired,
    feasible,
    reason: `${reason}${distanceNote}`,
  });

  if (from.centerId === to.centerId) {
    return result(false, "A transfer must cross centres.");
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return result(false, "Quantity must be a positive whole number.");
  }

  const expiry = new Date(`${from.expiryDate}T00:00:00`);
  if (daysBetween(today, expiry) <= transitDays) {
    return result(false, "The donor batch would expire before or during transit.");
  }

  const receiverDailyUse = getAverageDailyConsumption(to);
  const receiverCoverDays =
    receiverDailyUse > 0 ? to.currentStock / receiverDailyUse : Number.POSITIVE_INFINITY;
  if (receiverCoverDays < transitDays) {
    return result(false, "Transit is not faster than the receiver's current stock cover.");
  }

  const tripNote =
    tripsRequired > 1
      ? ` The quantity requires ${tripsRequired} trips of at most ${PER_TRIP_CAPACITY} units each.`
      : "";
  return result(
    true,
    `Donor expiry, receiver cover, and transport are compatible.${tripNote}`,
  );
}
