"use client";

import { useCallback, useState } from "react";
import { approveTransfer, rejectTransfer } from "@/lib/approval";
import type { RedistributionRecommendation } from "@/lib/stockout";
import type { AppData, TransferRecord } from "@/lib/types";
import type { TransferDecision } from "./medipulse-types";

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function useTransferActions(
  setData: (update: AppData | ((previous: AppData) => AppData)) => void,
  setToast: (message: string) => void,
  today: Date,
) {
  const [pendingDecision, setPendingDecision] = useState<TransferDecision | null>(null);

  const proposeTransfer = useCallback(
    (recommendation: RedistributionRecommendation) => {
      const transfer: TransferRecord = {
        id: createId("transfer"),
        itemId: recommendation.to.id,
        itemName: recommendation.itemName,
        fromCenterId: recommendation.from.centerId,
        fromCenterName: recommendation.from.centerName,
        toCenterId: recommendation.to.centerId,
        toCenterName: recommendation.to.centerName,
        quantity: recommendation.quantity,
        createdAt: new Date().toISOString(),
        status: "proposed",
        proposedBy: "Alex Morgan",
        proposedAt: new Date().toISOString(),
        decidedBy: null,
        decidedAt: null,
        expiryRiskUnitsSaved: recommendation.expiryRiskUnitsSaved,
        distanceKm: recommendation.distanceKm,
        transitDays: recommendation.transitDays,
        distanceUnknown: recommendation.distanceUnknown,
        tripsRequired: recommendation.tripsRequired,
      };
      setData((previousData) => ({
        ...previousData,
        transfers: [transfer, ...previousData.transfers],
      }));
      setToast(`${recommendation.quantity} units proposed for transfer.`);
    },
    [setData, setToast],
  );
  const confirmDecision = useCallback(() => {
    if (!pendingDecision) return;
    setData((previousData) => {
      const transfer = pendingDecision.transfer;
      if (pendingDecision.decision === "approved") {
        const result = approveTransfer(
          previousData.inventory,
          transfer,
          previousData.transfers,
          "Alex Morgan",
          today,
        );
        if (!result.changed || !result.transfer) return previousData;
        return {
          ...previousData,
          inventory: result.inventory,
          transfers: previousData.transfers.map((entry) =>
            entry.id === transfer.id ? result.transfer! : entry,
          ),
        };
      }
      const rejected = rejectTransfer(transfer, previousData.transfers, "Alex Morgan", today);
      if (!rejected) return previousData;
      return {
        ...previousData,
        transfers: previousData.transfers.map((entry) =>
          entry.id === transfer.id ? rejected : entry,
        ),
      };
    });
    setToast(
      pendingDecision.decision === "approved"
        ? "Transfer approved."
        : "Transfer proposal rejected.",
    );
    setPendingDecision(null);
  }, [pendingDecision, setData, setToast, today]);

  return { proposeTransfer, pendingDecision, setPendingDecision, confirmDecision };
}
