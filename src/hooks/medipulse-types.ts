import type { Dispatch, SetStateAction } from "react";
import type { ExpiryAssessment } from "@/lib/expiry";
import type { RedistributionRecommendation, StockoutAssessment } from "@/lib/stockout";
import type { AlertRecord, AlertStatus, AppData, InventoryItem, TransferRecord } from "@/lib/types";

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

export type Controller = {
  data: AppData;
  setData: (update: AppData | ((previous: AppData) => AppData)) => void;
  storageError: string;
  setStorageError: (error: string) => void;
  view: AppView;
  setView: Dispatch<SetStateAction<AppView>>;
  toast: string;
  setToast: Dispatch<SetStateAction<string>>;
  today: Date;
  centers: Array<[string, string]>;
  assessments: Map<string, StockoutAssessment>;
  expiryAssessments: Map<string, ExpiryAssessment>;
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
  setSearch: Dispatch<SetStateAction<string>>;
  inventoryFilter: string;
  setInventoryFilter: Dispatch<SetStateAction<string>>;
  centerFilter: string;
  setCenterFilter: Dispatch<SetStateAction<string>>;
  sortBy: string;
  setSortBy: Dispatch<SetStateAction<string>>;
  filteredInventory: InventoryItem[];
  alertFilter: string;
  setAlertFilter: Dispatch<SetStateAction<string>>;
  alertSeverityFilter: string;
  setAlertSeverityFilter: Dispatch<SetStateAction<string>>;
  filteredAlerts: WarningRow[];
  formOpen: boolean;
  setFormOpen: Dispatch<SetStateAction<boolean>>;
  editingItem: InventoryItem | null;
  openForm: (item?: InventoryItem) => void;
  saveItem: (item: InventoryItem) => void;
  deleteItem: (item: InventoryItem) => void;
  updateAlert: (itemId: string, status: AlertStatus) => void;
  proposeTransfer: (recommendation: RedistributionRecommendation) => void;
  pendingDecision: TransferDecision | null;
  setPendingDecision: Dispatch<SetStateAction<TransferDecision | null>>;
  confirmDecision: () => void;
  mobileSidebarOpen: boolean;
  setMobileSidebarOpen: Dispatch<SetStateAction<boolean>>;
  forecastItemId: string;
  setForecastItemId: Dispatch<SetStateAction<string>>;
  selectedForecast: InventoryItem | undefined;
  forecastData: Array<{ week: string; actual?: number; forecast?: number }>;
  forecastWeekly: number;
  chatInput: string;
  setChatInput: Dispatch<SetStateAction<string>>;
  chatMessages: ChatMessage[];
  sendQuestion: (question?: string) => void;
};
