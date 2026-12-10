"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useAssistant } from "./use-assistant";
import { useDerivedData } from "./use-derived-data";
import { useInventoryActions } from "./use-inventory-actions";
import { useTransferActions } from "./use-transfer-actions";
import type { Controller } from "./medipulse-types";
import { useWorkspace } from "./use-workspace";

export type { AppView, ChatMessage, TransferDecision, WarningRow } from "./medipulse-types";

const ControllerContext = createContext<Controller | null>(null);

function useController(): Controller {
  const workspace = useWorkspace();
  const derived = useDerivedData(workspace.data);
  const [toast, setToast] = useState("");
  const inventoryActions = useInventoryActions(workspace.setData, setToast);
  const transferActions = useTransferActions(workspace.setData, setToast, derived.today);
  const assistant = useAssistant(
    workspace.data,
    derived.assessments,
    derived.recommendations,
    derived.today,
  );

  return {
    ...workspace,
    ...derived,
    toast,
    setToast,
    ...inventoryActions,
    ...transferActions,
    ...assistant,
  };
}

/** Exposes controller state to the separated application views. */
export function MedipulseProvider({ children }: { children: ReactNode }) {
  const controller = useController();
  return <ControllerContext.Provider value={controller}>{children}</ControllerContext.Provider>;
}

/** Reads the current workspace controller. */
export function useMedipulse(): Controller {
  const controller = useContext(ControllerContext);
  if (!controller) throw new Error("useMedipulse must be used within MedipulseProvider.");
  return controller;
}
