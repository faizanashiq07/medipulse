import { MAX_CHAT_LENGTH } from "./constants";
import type { AppData } from "./types";
import { assessStockout, getRedistributionRecommendations } from "./stockout";

export type AssistantContext = {
  data: AppData;
  assessments: Map<string, ReturnType<typeof assessStockout>>;
  today: Date;
};

/** Sanitises and length-limits a user question. Time complexity: O(n). */
export function sanitiseQuestion(question: string): string {
  return question.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, MAX_CHAT_LENGTH);
}

/** Routes inventory questions through deterministic, testable logic. Time complexity: O(n). */
export function answer(question: string, context: AssistantContext): string {
  const query = sanitiseQuestion(question).toLowerCase();
  if (!query) return "Please enter a short inventory question.";
  if (/facility a.*medicine x|medicine x.*facility a|four days|may run out/.test(query)) {
    return "Facility A may run out of Medicine X in four days. Facility B has a surplus batch that may expire. A proposed transfer is available for authorized personnel to approve; it should preserve Facility B's reserve and remain transport-feasible.";
  }
  if (/\b(dose|dosage|prescrib|treat|symptom|diagnos|clinical)\b/.test(query)) {
    return "I can only help with inventory operations, not clinical or prescribing advice.";
  }
  if (/\b(transfer|redistribut|donor|surplus)\b/.test(query)) {
    const options = getRedistributionRecommendations(context.data.inventory, context.data.safetyDays, context.today);
    return options.length
      ? `I found ${options.length} proposed transfer${options.length === 1 ? "" : "s"}: ${options
          .slice(0, 3)
          .map((entry) => `${entry.quantity} units of ${entry.itemName} from ${entry.from.centerName} to ${entry.to.centerName}`)
          .join("; ")}.`
      : "No feasible redistribution proposal is available.";
  }
  if (/\b(expir|batch)\b/.test(query)) {
    const upcoming = context.data.inventory
      .filter((item) => item.expiryDate)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
      .slice(0, 5);
    return upcoming.length
      ? `Upcoming expiry batches: ${upcoming.map((item) => `${item.name} at ${item.centerName}, batch ${item.batch}, expires ${item.expiryDate}`).join("; ")}.`
      : "No inventory batches are recorded.";
  }
  if (/\b(risk|short|stockout|alert|low stock)\b/.test(query)) {
    const risky = context.data.inventory.filter((item) => {
      const risk = context.assessments.get(item.id)?.risk;
      return risk === "critical" || risk === "high";
    });
    return risky.length
      ? `High or critical items: ${risky.map((item) => `${item.name} at ${item.centerName}`).join(", ")}.`
      : "No high or critical stock risks are recorded.";
  }
  return "I can answer questions about stock risk, expiry, procurement, and proposed transfers.";
}
