import type { InventoryItem, RiskLevel } from "./types";
import { assessExpiry } from "./expiry";
import { getTransferFeasibility } from "./transport";
import { CRITICAL_DAYS_THRESHOLD, RISK_RANK, REDISTRIBUTION_TARGET_DAYS } from "./constants";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export type StockoutAssessment = {
  risk: RiskLevel;
  daysRemaining: number;
  daysUntilDelivery: number | null;
  deliveryOverdue: boolean;
  projectedAtDelivery: number | null;
  estimatedStockoutDate: Date | null;
  confirmedShortage: boolean;
  reason: string;
  recommendedQuantity: number;
  urgency: string;
};

export type RedistributionRecommendation = {
  id: string;
  itemName: string;
  strength: string;
  from: InventoryItem;
  to: InventoryItem;
  quantity: number;
  donorReserve: number;
  explanation: string;
  expiryRiskUnitsSaved: number;
  distanceKm: number;
  transitDays: number;
};

export function getAverageDailyConsumption(item: InventoryItem): number {
  const validHistory = item.history.filter(
    (weeklyTotal) => Number.isFinite(weeklyTotal) && weeklyTotal >= 0,
  );
  const historicalMean =
    validHistory.length > 0
      ? validHistory.reduce((total, weeklyTotal) => total + weeklyTotal, 0) /
        validHistory.length /
        7
      : 0;
  return historicalMean > 0 ? historicalMean : Math.max(0, item.avgDailyConsumption);
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysBetween(from: Date, to: Date): number {
  return Math.max(
    0,
    Math.ceil((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_IN_MS),
  );
}

export function assessStockout(
  item: InventoryItem,
  safetyDays: number,
  today = new Date(),
): StockoutAssessment {
  const dailyUse = getAverageDailyConsumption(item);
  const daysRemaining =
    dailyUse === 0 ? Number.POSITIVE_INFINITY : item.currentStock / dailyUse;
  const deliveryDate = item.expectedDeliveryDate
    ? new Date(`${item.expectedDeliveryDate}T00:00:00`)
    : null;
  const deliveryOverdue =
    deliveryDate !== null &&
    startOfDay(deliveryDate).getTime() < startOfDay(today).getTime();
  const daysUntilDelivery = deliveryDate
    ? daysBetween(today, deliveryDate)
    : null;
  const hasUsableDelivery = daysUntilDelivery !== null && !deliveryOverdue;
  const projectedAtDelivery =
    !hasUsableDelivery || daysUntilDelivery === null || dailyUse === 0
      ? null
      : Math.max(
          0,
          item.currentStock - dailyUse * daysUntilDelivery + item.incomingQuantity,
        );
  const stockoutBeforeDelivery =
    hasUsableDelivery &&
    daysUntilDelivery !== null &&
    daysRemaining <= daysUntilDelivery;
  const coveredAfterDelivery =
    projectedAtDelivery !== null &&
    projectedAtDelivery / Math.max(dailyUse, 0.01) >= safetyDays;

  let risk: RiskLevel = "low";
  if (item.currentStock <= 0) {
    risk = "critical";
  } else if (daysRemaining <= CRITICAL_DAYS_THRESHOLD) {
    risk = "critical";
  } else if (
    stockoutBeforeDelivery ||
    (projectedAtDelivery !== null && !coveredAfterDelivery)
  ) {
    risk = "high";
  } else if (
    daysRemaining <= safetyDays ||
    item.currentStock < item.minStock
  ) {
    risk = "medium";
  }

  let estimatedStockoutDate: Date | null = null;
  if (dailyUse > 0) {
    const stockoutDays = stockoutBeforeDelivery
      ? daysRemaining
      : daysUntilDelivery !== null && projectedAtDelivery !== null
        ? daysUntilDelivery + projectedAtDelivery / dailyUse
        : daysRemaining;
    estimatedStockoutDate = new Date(
      today.getTime() + stockoutDays * DAY_IN_MS,
    );
  }

  const confirmedShortage = item.currentStock <= 0;
  const leadTimeReason =
    deliveryOverdue
      ? "the scheduled delivery is overdue"
      : daysUntilDelivery === null
        ? "no incoming delivery is scheduled"
        : `the next delivery is ${daysUntilDelivery} day${daysUntilDelivery === 1 ? "" : "s"} away`;
  const reason = confirmedShortage
    ? "Recorded stock is at zero; this is a confirmed stockout."
    : deliveryOverdue
      ? `The scheduled delivery is overdue; current stock covers about ${daysRemaining.toFixed(1)} days.`
    : stockoutBeforeDelivery
      ? `Current stock covers about ${daysRemaining.toFixed(1)} days, but ${leadTimeReason}.`
      : risk === "critical"
        ? `Current stock covers only about ${daysRemaining.toFixed(1)} days at recent use.`
      : risk === "medium"
        ? `Stock is below its minimum or ${safetyDays}-day safety cover.`
        : risk === "high"
          ? `Projected stock at delivery is below the ${safetyDays}-day safety reserve.`
          : `Current stock covers about ${Math.floor(daysRemaining)} days at recent use.`;

  const targetStock = Math.max(
    item.minStock * 2,
    dailyUse * Math.max(30, safetyDays * 2) + item.safetyStock,
  );
  const usableIncomingQuantity = hasUsableDelivery ? item.incomingQuantity : 0;
  const recommendedQuantity = Math.max(
    0,
    Math.ceil(targetStock - item.currentStock - usableIncomingQuantity),
  );
  const urgency =
    risk === "critical"
      ? "Replenish today"
      : risk === "high"
        ? "Expedite within 24 hours"
        : risk === "medium"
          ? "Review this week"
          : "Routine monitoring";

  return {
    risk,
    daysRemaining,
    daysUntilDelivery,
    deliveryOverdue,
    projectedAtDelivery,
    estimatedStockoutDate,
    confirmedShortage,
    reason,
    recommendedQuantity,
    urgency,
  };
}

export function getRedistributionRecommendations(
  inventory: InventoryItem[],
  safetyDays: number,
  today = new Date(),
): RedistributionRecommendation[] {
  const recommendations: RedistributionRecommendation[] = [];
  const targetDays = Math.max(REDISTRIBUTION_TARGET_DAYS, safetyDays * 2);
  const medicines = new Map<string, InventoryItem[]>();
  for (const item of inventory) {
    const key = `${item.genericName.toLowerCase()}|${item.strength.toLowerCase()}`;
    const entries = medicines.get(key);
    if (entries) entries.push(item);
    else medicines.set(key, [item]);
  }

  for (const matching of medicines.values()) {
    if (matching.length < 2) continue;
    const donors = matching
      .map((item) => ({
        item,
        surplus: Math.max(
          0,
          item.currentStock - Math.max(item.minStock, item.safetyStock),
        ),
      }))
      .filter(({ surplus }) => surplus > 0)
      .sort((a, b) => {
        const aExpiry = assessExpiry(a.item, today);
        const bExpiry = assessExpiry(b.item, today);
        if (aExpiry.atRiskUnits !== bExpiry.atRiskUnits) {
          return bExpiry.atRiskUnits - aExpiry.atRiskUnits;
        }
        return b.surplus - a.surplus;
      });
    const receivers = matching
      .map((item) => {
        const assessment = assessStockout(item, safetyDays, today);
        const usableIncomingQuantity =
          item.expectedDeliveryDate && !assessment.deliveryOverdue
            ? item.incomingQuantity
            : 0;
        const target = Math.ceil(
          item.minStock +
            getAverageDailyConsumption(item) * targetDays,
        );
        return {
          item,
          deficit: Math.max(
            0,
            target - item.currentStock - usableIncomingQuantity,
          ),
          risk: assessment.risk,
          assessment,
        };
      })
      .filter(({ deficit, risk }) => deficit > 0 && risk !== "low")
      .sort(
        (a, b) =>
          RISK_RANK[a.risk] - RISK_RANK[b.risk],
      );

    for (const receiver of receivers) {
      for (const donor of donors) {
        if (donor.item.centerId === receiver.item.centerId || donor.surplus <= 0) {
          continue;
        }
        const quantity = Math.min(donor.surplus, receiver.deficit);
        if (quantity <= 0) continue;
        const expiry = assessExpiry(donor.item, today);
        const feasibility = getTransferFeasibility(donor.item, receiver.item, quantity, today);
        if (!feasibility.feasible) continue;
        const reserve = Math.max(donor.item.minStock, donor.item.safetyStock);
        const donorDays = Math.floor(
          (donor.item.currentStock - quantity) /
            Math.max(getAverageDailyConsumption(donor.item), 0.01),
        );
        const deliveryClause = receiver.item.expectedDeliveryDate
          ? receiver.assessment.deliveryOverdue
            ? "; scheduled delivery is overdue"
            : `; incoming delivery is ${daysBetween(
                today,
                new Date(`${receiver.item.expectedDeliveryDate}T00:00:00`),
              )} days away`
          : "";
        recommendations.push({
          id: `${donor.item.id}-${receiver.item.id}`,
          itemName: receiver.item.name,
          strength: receiver.item.strength,
          from: donor.item,
          to: receiver.item,
          quantity,
          donorReserve: reserve,
          explanation: `${donor.item.centerName} retains ${donor.item.currentStock - quantity} units (${donorDays} days of cover), above its ${reserve}-unit reserve. ${receiver.item.centerName} is below its ${targetDays}-day target${deliveryClause}.`,
          expiryRiskUnitsSaved: Math.min(quantity, expiry.atRiskUnits),
          distanceKm: feasibility.distanceKm,
          transitDays: feasibility.transitDays,
        });
        donor.surplus -= quantity;
        receiver.deficit -= quantity;
        if (receiver.deficit <= 0) break;
      }
    }
  }
  return recommendations;
}

export function applyRedistributionTransfer(
  inventory: InventoryItem[],
  recommendationId: string,
  safetyDays: number,
  today = new Date(),
) {
  const recommendation = getRedistributionRecommendations(
    inventory,
    safetyDays,
    today,
  ).find((entry) => entry.id === recommendationId);
  if (!recommendation) return null;

  const donor = inventory.find((item) => item.id === recommendation.from.id);
  const receiver = inventory.find((item) => item.id === recommendation.to.id);
  if (
    !donor ||
    !receiver ||
    donor.currentStock - recommendation.quantity < recommendation.donorReserve
  ) {
    return null;
  }

  return {
    recommendation,
    inventory: inventory.map((item) =>
      item.id === donor.id
        ? { ...item, currentStock: item.currentStock - recommendation.quantity }
        : item.id === receiver.id
          ? { ...item, currentStock: item.currentStock + recommendation.quantity }
          : item,
    ),
  };
}
