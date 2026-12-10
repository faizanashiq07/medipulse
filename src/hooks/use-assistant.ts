"use client";

import { useCallback, useState } from "react";
import { answer } from "@/lib/assistant";
import type { RedistributionRecommendation, StockoutAssessment } from "@/lib/stockout";
import type { AppData } from "@/lib/types";
import type { ChatMessage } from "./medipulse-types";

export function useAssistant(
  data: AppData,
  assessments: Map<string, StockoutAssessment>,
  recommendations: RedistributionRecommendation[],
  today: Date,
) {
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi Alex, I’m Pulse. I can help you spot stock risks, compare centre inventory, and plan replenishment using this workspace.",
    },
  ]);
  const sendQuestion = useCallback(
    (question?: string) => {
      const text = (question ?? chatInput).trim();
      if (!text) return;
      const response = answer(text, { data, assessments, recommendations, today });
      setChatMessages((messages) =>
        [
          ...messages,
          { role: "user" as const, text },
          { role: "assistant" as const, text: response },
        ].slice(-30),
      );
      setChatInput("");
    },
    [chatInput, data, assessments, recommendations, today],
  );
  return { chatInput, setChatInput, chatMessages, sendQuestion };
}
