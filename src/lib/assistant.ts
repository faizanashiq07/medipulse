import { MAX_CHAT_LENGTH } from "./constants";
import { assessExpiry } from "./expiry";
import { formatDate, formatStockCover, riskLabel } from "./format";
import { explainRisk } from "./insights";
import { planProcurement } from "./procurement";
import {
  assessStockout,
  getRedistributionRecommendations,
  type RedistributionRecommendation,
  type StockoutAssessment,
} from "./stockout";
import type { AppData, InventoryItem } from "./types";

export type AssistantContext = {
  data: AppData;
  assessments: Map<string, StockoutAssessment>;
  recommendations: RedistributionRecommendation[];
  today: Date;
};

/** Sanitises and length-limits a user question. Time complexity: O(n). */
export function sanitiseQuestion(question: string): string {
  return question
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, MAX_CHAT_LENGTH);
}

function findItems(query: string, inventory: InventoryItem[]): InventoryItem[] {
  const medicines = inventory.filter((item) =>
    [item.name, item.genericName].some((name) => query.includes(name.toLowerCase())),
  );
  const centers = new Set(
    inventory
      .filter(
        (item) =>
          query.includes(item.centerName.toLowerCase()) ||
          query.includes(item.centerId.toLowerCase()),
      )
      .map((item) => item.centerId),
  );
  if (!medicines.length && /\bmedicine\s+[\w-]+\b/.test(query)) return [];
  const matchingMedicines = medicines.length
    ? inventory.filter((item) =>
        medicines.some(
          (medicine) =>
            medicine.genericName.toLowerCase() === item.genericName.toLowerCase() &&
            medicine.strength.toLowerCase() === item.strength.toLowerCase(),
        ),
      )
    : inventory;
  return centers.size
    ? matchingMedicines.filter((item) => centers.has(item.centerId))
    : matchingMedicines;
}

function formatTransfer(recommendation: RedistributionRecommendation): string {
  const distance = recommendation.distanceUnknown
    ? `distance unknown, assumed ${recommendation.distanceKm} km`
    : `${recommendation.distanceKm} km`;
  return `${recommendation.quantity} units of ${recommendation.itemName} from ${recommendation.from.centerName} to ${recommendation.to.centerName} (${distance}, ${recommendation.transitDays} transit day${recommendation.transitDays === 1 ? "" : "s"}, ${recommendation.tripsRequired} trip(s), ${recommendation.expiryRiskUnitsSaved} expiry-risk units saved). ${recommendation.feasibilityReason}`;
}

function relevantTransfers(
  items: InventoryItem[],
  context: AssistantContext,
): RedistributionRecommendation[] {
  const ids = new Set(items.map((item) => item.id));
  const recommendations =
    context.recommendations.length > 0
      ? context.recommendations
      : getRedistributionRecommendations(
          context.data.inventory,
          context.data.safetyDays,
          context.today,
        );
  return recommendations.filter(
    (recommendation) => ids.has(recommendation.from.id) || ids.has(recommendation.to.id),
  );
}

/** Answers inventory questions from current workspace data. Time complexity: O(n log n). */
export function answer(question: string, context: AssistantContext): string {
  const query = sanitiseQuestion(question).toLowerCase();
  if (!query) return "Please enter a short inventory question.";
  if (/\b(dose|dosage|prescrib|treat|symptom|diagnos|clinical)\b/.test(query)) {
    return "I can only help with inventory operations, not clinical or prescribing advice.";
  }

  const items = findItems(query, context.data.inventory);
  if (!items.length) return "I couldn't find matching inventory for that medicine or facility.";

  if (/\b(procure|purchase|order|replenish|reorder)\b/.test(query)) {
    return items
      .map((item) => {
        const plan = planProcurement(item, context.data.safetyDays, context.today);
        return `${item.name} at ${item.centerName}: order ${plan.orderQuantity} units; reorder by ${formatDate(plan.reorderByDate)} (${plan.urgency}). ${plan.reason}`;
      })
      .join(" ");
  }

  if (/\b(expir\w*|batch)\b/.test(query) && !/\b(run out|stockout|shortage)\b/.test(query)) {
    return items
      .map((item) => {
        const assessment = assessExpiry(item, context.today);
        return `${item.name} at ${item.centerName}, batch ${item.batch}: ${assessment.status}, ${assessment.daysToExpiry} days to expiry, ${assessment.atRiskUnits} units at risk. Recommended action: ${assessment.recommendedAction}.`;
      })
      .join(" ");
  }

  if (
    /\b(transfer|redistribut|donor|surplus)\b/.test(query) &&
    !/\b(run out|stockout|shortage)\b/.test(query)
  ) {
    const transfers = relevantTransfers(items, context);
    return transfers.length
      ? `Feasible transfer proposals: ${transfers.slice(0, 3).map(formatTransfer).join("; ")}.`
      : "No feasible redistribution proposal is available for that medicine or facility.";
  }

  if (/\b(risk|short|stock|stockout|alert|run out|cover)\b/.test(query)) {
    const details = items.map((item) => {
      const assessment =
        context.assessments.get(item.id) ??
        assessStockout(item, context.data.safetyDays, context.today);
      const insight = explainRisk(item, assessment, context.recommendations);
      return `${item.name} at ${item.centerName}: ${riskLabel(assessment.risk)} risk, ${formatStockCover(assessment.daysRemaining)} of cover. Cause: ${insight.cause} Recommended action: ${insight.recommendedAction}`;
    });
    const transfers = relevantTransfers(items, context);
    const transferSummary = transfers.length
      ? ` Transfer option: ${transfers.slice(0, 3).map(formatTransfer).join("; ")}.`
      : "";
    return `${details.join(" ")}${transferSummary}`;
  }

  return "I can answer questions about stock risk, expiry, procurement, and proposed transfers.";
}
