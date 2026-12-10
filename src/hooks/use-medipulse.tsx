"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useDeferredValue,
  type ReactNode,
} from "react";
import { assessExpiry } from "@/lib/expiry";
import { answer } from "@/lib/assistant";
import { approveTransfer, rejectTransfer } from "@/lib/approval";
import { seedInventory } from "@/lib/seed";
import {
  assessStockout,
  getAverageDailyConsumption,
  getRedistributionRecommendations,
  type RedistributionRecommendation,
  type StockoutAssessment,
} from "@/lib/stockout";
import { RISK_RANK, WEEKLY_TREND_RATE } from "@/lib/constants";
import type {
  AlertRecord,
  AlertStatus,
  AppData,
  InventoryItem,
  TransferRecord,
} from "@/lib/types";
import { useWorkspace } from "./use-workspace";

export type AppView =
  | "overview"
  | "inventory"
  | "alerts"
  | "redistribution"
  | "forecast"
  | "expiry"
  | "procurement"
  | "assistant";
export type ChatMessage = { role: "assistant" | "user"; text: string };
export type WarningRow = {
  item: InventoryItem;
  assessment: StockoutAssessment;
  record: AlertRecord | undefined;
};
export type TransferDecision = { transfer: TransferRecord; decision: "approved" | "rejected" };

type Controller = {
  data: AppData;
  setData: (update: AppData | ((previous: AppData) => AppData)) => void;
  storageError: string;
  setStorageError: (error: string) => void;
  view: AppView;
  setView: (view: AppView) => void;
  toast: string;
  setToast: (message: string) => void;
  today: Date;
  centers: Array<[string, string]>;
  assessments: Map<string, StockoutAssessment>;
  expiryAssessments: Map<string, ReturnType<typeof assessExpiry>>;
  allWarnings: WarningRow[];
  activeAlerts: WarningRow[];
  recommendations: RedistributionRecommendation[];
  criticalCount: number;
  riskCount: number;
  uniqueMedicineCount: number;
  chartHistory: Array<{ week: string; consumption: number }>;
  inventoryBars: Array<{ name: string; count: number; fill: string }>;
  consumptionChange: number | null;
  search: string;
  setSearch: (value: string) => void;
  inventoryFilter: string;
  setInventoryFilter: (value: string) => void;
  centerFilter: string;
  setCenterFilter: (value: string) => void;
  sortBy: string;
  setSortBy: (value: string) => void;
  filteredInventory: InventoryItem[];
  alertFilter: string;
  setAlertFilter: (value: string) => void;
  alertSeverityFilter: string;
  setAlertSeverityFilter: (value: string) => void;
  filteredAlerts: WarningRow[];
  formOpen: boolean;
  setFormOpen: (open: boolean) => void;
  editingItem: InventoryItem | null;
  openForm: (item?: InventoryItem) => void;
  saveItem: (item: InventoryItem) => void;
  deleteItem: (item: InventoryItem) => void;
  updateAlert: (itemId: string, status: AlertStatus) => void;
  proposeTransfer: (recommendation: RedistributionRecommendation) => void;
  pendingDecision: TransferDecision | null;
  setPendingDecision: (decision: TransferDecision | null) => void;
  confirmDecision: () => void;
  mobileSidebarOpen: boolean;
  setMobileSidebarOpen: (open: boolean) => void;
  forecastItemId: string;
  setForecastItemId: (id: string) => void;
  selectedForecast: InventoryItem | undefined;
  forecastData: Array<{ week: string; actual?: number; forecast?: number }>;
  forecastWeekly: number;
  chatInput: string;
  setChatInput: (value: string) => void;
  chatMessages: ChatMessage[];
  sendQuestion: (question?: string) => void;
};

const ControllerContext = createContext<Controller | null>(null);
const WEEK_LABELS = [
  "8 wk ago",
  "7 wk ago",
  "6 wk ago",
  "5 wk ago",
  "4 wk ago",
  "3 wk ago",
  "2 wk ago",
  "Last wk",
];
const FALLBACK_DATE = new Date("2026-12-05T00:00:00.000Z");

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

/** Owns app state and derived inventory data. Complexity: O(n log n) per inventory update. */
function useController(): Controller {
  const { data, setData, storageError, setStorageError } = useWorkspace();
  const [view, setView] = useState<AppView>("overview");
  const [today, setToday] = useState(FALLBACK_DATE);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [inventoryFilter, setInventoryFilter] = useState("all");
  const [centerFilter, setCenterFilter] = useState("all");
  const [sortBy, setSortBy] = useState("risk");
  const [alertFilter, setAlertFilter] = useState("active");
  const [alertSeverityFilter, setAlertSeverityFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [forecastItemId, setForecastItemId] = useState(seedInventory[0].id);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi Alex, I’m Pulse. I can help you spot stock risks, compare centre inventory, and plan replenishment using this workspace.",
    },
  ]);
  const assessments = useMemo(
    () =>
      new Map(
        data.inventory.map((item) => [item.id, assessStockout(item, data.safetyDays, today)]),
      ),
    [data.inventory, data.safetyDays, today],
  );
  const expiryAssessments = useMemo(
    () => new Map(data.inventory.map((item) => [item.id, assessExpiry(item, today)])),
    [data.inventory, today],
  );
  const centers = useMemo(
    () =>
      Array.from(new Map(data.inventory.map((item) => [item.centerId, item.centerName])).entries()),
    [data.inventory],
  );
  const allWarnings = useMemo(() => {
    const recordsByItem = new Map(data.alerts.map((alert) => [alert.itemId, alert]));
    return data.inventory
      .map((item) => ({
        item,
        assessment: assessments.get(item.id)!,
        record: recordsByItem.get(item.id),
      }))
      .filter(({ assessment }) => assessment.risk !== "low")
      .sort((a, b) => RISK_RANK[a.assessment.risk] - RISK_RANK[b.assessment.risk]);
  }, [data.inventory, data.alerts, assessments]);
  const activeAlerts = useMemo(
    () => allWarnings.filter(({ record }) => record?.status !== "resolved"),
    [allWarnings],
  );
  const recommendations = useMemo(
    () =>
      getRedistributionRecommendations(
        data.inventory,
        data.safetyDays,
        today,
        assessments,
        expiryAssessments,
      ),
    [data.inventory, data.safetyDays, today, assessments, expiryAssessments],
  );
  const criticalCount = activeAlerts.filter(
    ({ assessment }) => assessment.risk === "critical",
  ).length;
  const riskCount = allWarnings.length;
  const uniqueMedicineCount = new Set(
    data.inventory.map((item) => `${item.genericName}|${item.strength}`),
  ).size;
  const chartHistory = WEEK_LABELS.map((week, index) => ({
    week,
    consumption: data.inventory.reduce(
      (sum, item) => sum + (item.history[index] ?? item.avgDailyConsumption * 7),
      0,
    ),
  }));
  const previous = chartHistory.slice(0, 4).reduce((sum, item) => sum + item.consumption, 0);
  const recent = chartHistory.slice(4).reduce((sum, item) => sum + item.consumption, 0);
  const consumptionChange = previous > 0 ? ((recent - previous) / previous) * 100 : null;
  const inventoryBars = [
    {
      name: "Healthy",
      count: data.inventory.filter((item) => assessments.get(item.id)?.risk === "low").length,
      fill: "#23a785",
    },
    {
      name: "Watch",
      count: data.inventory.filter((item) => assessments.get(item.id)?.risk === "medium").length,
      fill: "#e7a847",
    },
    {
      name: "At risk",
      count: data.inventory.filter((item) =>
        ["high", "critical"].includes(assessments.get(item.id)?.risk ?? ""),
      ).length,
      fill: "#d96369",
    },
  ];
  const filteredInventory = useMemo(
    () =>
      data.inventory
        .filter((item) => {
          const query = deferredSearch.trim().toLowerCase();
          const matchesQuery =
            !query ||
            [
              item.name,
              item.genericName,
              item.category,
              item.strength,
              item.batch,
              item.centerName,
            ].some((value) => value.toLowerCase().includes(query));
          return (
            matchesQuery &&
            (inventoryFilter === "all" || assessments.get(item.id)?.risk === inventoryFilter) &&
            (centerFilter === "all" || item.centerId === centerFilter)
          );
        })
        .sort((a, b) => {
          if (sortBy === "name") return a.name.localeCompare(b.name);
          if (sortBy === "stock") return a.currentStock - b.currentStock;
          if (sortBy === "expiry") return a.expiryDate.localeCompare(b.expiryDate);
          return RISK_RANK[assessments.get(a.id)!.risk] - RISK_RANK[assessments.get(b.id)!.risk];
        }),
    [data.inventory, deferredSearch, inventoryFilter, centerFilter, sortBy, assessments],
  );
  const filteredAlerts = allWarnings.filter(({ assessment, record }) => {
    const status = record?.status ?? "open";
    return (
      (alertFilter === "active" ? status !== "resolved" : status === alertFilter) &&
      (alertSeverityFilter === "all" || assessment.risk === alertSeverityFilter)
    );
  });
  const selectedForecast =
    data.inventory.find((item) => item.id === forecastItemId) ?? data.inventory[0];
  const forecastData = selectedForecast
    ? [
        ...selectedForecast.history.map((actual, index) => ({
          week: WEEK_LABELS[index],
          actual,
          forecast: undefined,
        })),
        ...[1, 2, 3, 4].map((week) => ({
          week: `+${week} wk`,
          actual: undefined,
          forecast: Math.round(
            getAverageDailyConsumption(selectedForecast) *
              7 *
              (1 + data.seasonalAdjustment / 100) *
              (1 + week * WEEKLY_TREND_RATE),
          ),
        })),
      ]
    : [];
  const forecastWeekly = selectedForecast
    ? Math.round(
        getAverageDailyConsumption(selectedForecast) * 7 * (1 + data.seasonalAdjustment / 100),
      )
    : 0;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setToday(new Date()));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const openForm = useCallback((item?: InventoryItem) => {
    setEditingItem(item ?? null);
    setFormOpen(true);
  }, []);
  const saveItem = useCallback(
    (item: InventoryItem) => {
      setData((previousData) => {
        const exists = previousData.inventory.some((entry) => entry.id === item.id);
        return {
          ...previousData,
          inventory: exists
            ? previousData.inventory.map((entry) => (entry.id === item.id ? item : entry))
            : [item, ...previousData.inventory],
        };
      });
      setFormOpen(false);
      setToast("Medicine record saved.");
    },
    [setData],
  );
  const deleteItem = useCallback(
    (item: InventoryItem) => {
      if (!window.confirm(`Delete ${item.name} at ${item.centerName}? This cannot be undone.`))
        return;
      setData((previousData) => ({
        ...previousData,
        inventory: previousData.inventory.filter((entry) => entry.id !== item.id),
        alerts: previousData.alerts.filter((entry) => entry.itemId !== item.id),
      }));
      setToast(`${item.name} was removed from inventory.`);
    },
    [setData],
  );
  const updateAlert = useCallback(
    (itemId: string, status: AlertStatus) => {
      setData((previousData) => {
        const existing = previousData.alerts.find((entry) => entry.itemId === itemId);
        const updated: AlertRecord = existing
          ? { ...existing, status }
          : {
              id: createId("alert"),
              itemId,
              status,
              createdAt: new Date().toISOString().slice(0, 10),
            };
        return {
          ...previousData,
          alerts: existing
            ? previousData.alerts.map((entry) => (entry.itemId === itemId ? updated : entry))
            : [updated, ...previousData.alerts],
        };
      });
      setToast(status === "resolved" ? "Alert marked as resolved." : "Alert acknowledged.");
    },
    [setData],
  );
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
    [setData],
  );
  const [pendingDecision, setPendingDecision] = useState<TransferDecision | null>(null);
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
  }, [pendingDecision, setData, today]);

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
  return {
    data,
    setData,
    storageError,
    setStorageError,
    view,
    setView,
    toast,
    setToast,
    today,
    centers,
    assessments,
    expiryAssessments,
    allWarnings,
    activeAlerts,
    recommendations,
    criticalCount,
    riskCount,
    uniqueMedicineCount,
    chartHistory,
    inventoryBars,
    consumptionChange,
    search,
    setSearch,
    inventoryFilter,
    setInventoryFilter,
    centerFilter,
    setCenterFilter,
    sortBy,
    setSortBy,
    filteredInventory,
    alertFilter,
    setAlertFilter,
    alertSeverityFilter,
    setAlertSeverityFilter,
    filteredAlerts,
    formOpen,
    setFormOpen,
    editingItem,
    openForm,
    saveItem,
    deleteItem,
    updateAlert,
    proposeTransfer,
    pendingDecision,
    setPendingDecision,
    confirmDecision,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    forecastItemId,
    setForecastItemId,
    selectedForecast,
    forecastData,
    forecastWeekly,
    chatInput,
    setChatInput,
    chatMessages,
    sendQuestion,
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
