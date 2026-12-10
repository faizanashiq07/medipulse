import type { InventoryItem, RiskLevel } from "./types";
import type { RedistributionRecommendation } from "./stockout";

export type RiskInsight = {
  cause: string;
  affectedFacilities: string[];
  recommendedAction: string;
};

/** Returns a structured, human-readable explanation of stock risk. Time complexity: O(r + f). */
export function explainRisk(
  item: InventoryItem,
  assessment: { risk: RiskLevel; reason: string },
  recommendations: RedistributionRecommendation[],
): RiskInsight {
  const related = recommendations.filter(
    (entry) => entry.to.id === item.id || entry.from.id === item.id,
  );
  return {
    cause: assessment.reason,
    affectedFacilities: Array.from(
      new Set([
        item.centerName,
        ...related.flatMap((entry) => [entry.from.centerName, entry.to.centerName]),
      ]),
    ),
    recommendedAction: related.length
      ? `Consider proposed transfer: ${related
          .slice(0, 3)
          .map((entry) => `${entry.quantity} units from ${entry.from.centerName}`)
          .join("; ")}.`
      : "Review replenishment timing and supplier delivery.",
  };
}
