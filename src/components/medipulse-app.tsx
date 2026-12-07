"use client";

import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  Filter,
  HeartPulse,
  LayoutDashboard,
  Lightbulb,
  MapPin,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Package,
  Pill,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Truck,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { seedAlerts, seedInventory } from "@/lib/seed";
import {
  applyRedistributionTransfer,
  assessStockout,
  getAverageDailyConsumption,
  getRedistributionRecommendations,
} from "@/lib/stockout";
import type {
  AlertRecord,
  AlertStatus,
  AppData,
  InventoryItem,
  RiskLevel,
  TransferRecord,
} from "@/lib/types";
import { assessExpiry } from "@/lib/expiry";
import { planProcurement } from "@/lib/procurement";
import { approveTransfer, rejectTransfer } from "@/lib/approval";
import { sanitiseQuestion } from "@/lib/assistant";
import { STORAGE_KEY } from "@/lib/constants";

type View = "overview" | "inventory" | "alerts" | "redistribution" | "forecast" | "expiry" | "procurement" | "assistant";
type ChatMessage = { role: "assistant" | "user"; text: string };
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const HISTORY_LABELS = ["8 wk ago", "7 wk ago", "6 wk ago", "5 wk ago", "4 wk ago", "3 wk ago", "2 wk ago", "Last wk"];

const navigation: Array<{ id: View; label: string; icon: LucideIcon }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "inventory", label: "Medicine inventory", icon: Package },
  { id: "alerts", label: "Early warnings", icon: Bell },
  { id: "redistribution", label: "Redistribution", icon: ArrowLeftRight },
  { id: "forecast", label: "Demand forecast", icon: Activity },
  { id: "expiry", label: "Expiry", icon: CalendarDays },
  { id: "procurement", label: "Procurement", icon: Truck },
  { id: "assistant", label: "Pulse assistant", icon: Sparkles },
];

const initialData: AppData = {
  inventory: seedInventory,
  alerts: seedAlerts,
  transfers: [],
  safetyDays: 14,
  seasonalAdjustment: 8,
};
const FALLBACK_ASSESSMENT_DATE = new Date("2026-12-05T00:00:00.000Z");
type WorkspaceSnapshot = { data: AppData; error: string };
const serverWorkspaceSnapshot: WorkspaceSnapshot = { data: initialData, error: "" };
let workspaceSnapshot = serverWorkspaceSnapshot;
let browserDataLoaded = false;
let storageListenerAttached = false;
const workspaceListeners = new Set<() => void>();

function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<AppData>;
  const isNonNegativeNumber = (entry: unknown): entry is number =>
    typeof entry === "number" && Number.isFinite(entry) && entry >= 0;
  const isValidDate = (entry: unknown) =>
    typeof entry === "string" && !Number.isNaN(Date.parse(entry));
  const isInventoryItem = (item: unknown): item is InventoryItem => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as Partial<InventoryItem>;
    return (
      typeof candidate.id === "string" &&
      typeof candidate.name === "string" &&
      typeof candidate.genericName === "string" &&
      typeof candidate.category === "string" &&
      typeof candidate.strength === "string" &&
      typeof candidate.batch === "string" &&
      isValidDate(candidate.expiryDate) &&
      typeof candidate.centerId === "string" &&
      typeof candidate.centerName === "string" &&
      isNonNegativeNumber(candidate.currentStock) &&
      isNonNegativeNumber(candidate.minStock) &&
      isNonNegativeNumber(candidate.safetyStock) &&
      isNonNegativeNumber(candidate.avgDailyConsumption) &&
      candidate.avgDailyConsumption > 0 &&
      typeof candidate.supplier === "string" &&
      (candidate.expectedDeliveryDate === null || isValidDate(candidate.expectedDeliveryDate)) &&
      isNonNegativeNumber(candidate.incomingQuantity) &&
      Array.isArray(candidate.history) &&
      candidate.history.every(isNonNegativeNumber)
    );
  };
  const isAlertRecord = (alert: unknown): alert is AlertRecord => {
    if (!alert || typeof alert !== "object") return false;
    const candidate = alert as Partial<AlertRecord>;
    return (
      typeof candidate.id === "string" &&
      typeof candidate.itemId === "string" &&
      ["open", "acknowledged", "resolved"].includes(candidate.status ?? "") &&
      typeof candidate.createdAt === "string"
    );
  };
  const isTransferRecord = (transfer: unknown): transfer is TransferRecord => {
    if (!transfer || typeof transfer !== "object") return false;
    const candidate = transfer as Partial<TransferRecord>;
    return (
      typeof candidate.id === "string" &&
      typeof candidate.itemId === "string" &&
      typeof candidate.itemName === "string" &&
      typeof candidate.fromCenterId === "string" &&
      typeof candidate.fromCenterName === "string" &&
      typeof candidate.toCenterId === "string" &&
      typeof candidate.toCenterName === "string" &&
      isNonNegativeNumber(candidate.quantity) &&
      candidate.quantity > 0 &&
      typeof candidate.createdAt === "string"
    );
  };
  return (
    Array.isArray(data.inventory) &&
    data.inventory.every(isInventoryItem) &&
    Array.isArray(data.alerts) &&
    data.alerts.every(isAlertRecord) &&
    Array.isArray(data.transfers) &&
    data.transfers.every(isTransferRecord) &&
    typeof data.safetyDays === "number" &&
    data.safetyDays >= 1 &&
    typeof data.seasonalAdjustment === "number" &&
    data.seasonalAdjustment >= -25 &&
    data.seasonalAdjustment <= 35
  );
}

function notifyWorkspaceListeners() {
  workspaceListeners.forEach((listener) => listener());
}

function loadWorkspaceFromBrowser() {
  if (typeof window === "undefined" || browserDataLoaded) return;
  browserDataLoaded = true;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      workspaceSnapshot = serverWorkspaceSnapshot;
      return;
    }
    const parsed: unknown = JSON.parse(saved);
    if (!isAppData(parsed)) throw new Error("Saved workspace has an invalid format.");
    workspaceSnapshot = { data: parsed, error: "" };
  } catch (error) {
    workspaceSnapshot = {
      data: initialData,
      error: error instanceof Error
        ? `Saved data could not be loaded: ${error.message}`
        : "Saved data could not be loaded.",
    };
  }
}

function getWorkspaceSnapshot() {
  loadWorkspaceFromBrowser();
  return workspaceSnapshot;
}

function subscribeWorkspace(listener: () => void) {
  workspaceListeners.add(listener);
  if (typeof window !== "undefined" && !storageListenerAttached) {
    window.addEventListener("storage", (event) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      browserDataLoaded = false;
      loadWorkspaceFromBrowser();
      notifyWorkspaceListeners();
    });
    storageListenerAttached = true;
  }
  return () => workspaceListeners.delete(listener);
}

function useWorkspaceData() {
  const snapshot = useSyncExternalStore(
    subscribeWorkspace,
    getWorkspaceSnapshot,
    () => serverWorkspaceSnapshot,
  );
  const setData = (update: AppData | ((previous: AppData) => AppData)) => {
    const next = typeof update === "function" ? update(workspaceSnapshot.data) : update;
    workspaceSnapshot = { data: next, error: "" };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      workspaceSnapshot = {
        data: next,
        error: error instanceof Error
          ? `Changes are not being saved on this device: ${error.message}`
          : "Changes are not being saved on this device.",
      };
    }
    browserDataLoaded = true;
    notifyWorkspaceListeners();
  };
  const setStorageError = (error: string) => {
    workspaceSnapshot = { ...workspaceSnapshot, error };
    notifyWorkspaceListeners();
  };
  return { data: snapshot.data, setData, storageError: snapshot.error, setStorageError };
}

function formatDate(value: string | Date | null) {
  if (!value) return "Not scheduled";
  const date = value instanceof Date
    ? value
    : new Date(value.includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function riskLabel(risk: RiskLevel) {
  return risk.charAt(0).toUpperCase() + risk.slice(1);
}

function stockPercent(item: InventoryItem) {
  return Math.min(100, Math.round((item.currentStock / Math.max(item.minStock * 2, 1)) * 100));
}

function formatStockCover(days: number) {
  if (days === Number.POSITIVE_INFINITY) return "No recent use";
  if (days < 1) return "<1 day";
  return `${days.toFixed(1)} days`;
}

function formatDailyUse(units: number) {
  return Number(units.toFixed(1)).toLocaleString("en");
}

function daysUntilDate(today: Date, date: string) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(`${date}T00:00:00`);
  return Math.ceil((end.getTime() - start.getTime()) / DAY_IN_MS);
}

function todayLabel(today: Date) {
  return new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(today);
}

function makeId(prefix: string) {
  return `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Date.now()}`;
}

function StatusBadge({ risk }: { risk: RiskLevel }) {
  return <span className={`risk-badge risk-${risk}`}><span />{riskLabel(risk)}</span>;
}

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  tone: string;
}) {
  return (
    <article className="stat-card">
      <div className={`stat-icon ${tone}`}><Icon size={19} strokeWidth={1.8} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-detail">
        <span className="detail-dot" />
        {detail}
      </div>
    </article>
  );
}

function EmptyState({ icon: Icon, title, detail }: { icon: LucideIcon; title: string; detail: string }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Icon size={22} /></div>
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}

function InventoryForm({
  item,
  inventory,
  onSave,
  onClose,
}: {
  item: InventoryItem | null;
  inventory: InventoryItem[];
  onSave: (item: InventoryItem) => void;
  onClose: () => void;
}) {
  const centers = Array.from(
    new Map(inventory.map((entry) => [entry.centerId, entry.centerName])).entries(),
  );
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: item?.name ?? "",
    category: item?.category ?? "Antibiotic",
    strength: item?.strength ?? "",
    batch: item?.batch ?? "",
    expiryDate: item?.expiryDate ?? "",
    centerId: item?.centerId ?? centers[0]?.[0] ?? "",
    currentStock: String(item?.currentStock ?? ""),
    minStock: String(item?.minStock ?? ""),
    safetyStock: String(item?.safetyStock ?? ""),
    avgDailyConsumption: String(item ? getAverageDailyConsumption(item) : ""),
    supplier: item?.supplier ?? "",
    supplierLeadTimeDays: String(item?.supplierLeadTimeDays ?? 7),
    expectedDeliveryDate: item?.expectedDeliveryDate ?? "",
    incomingQuantity: String(item?.incomingQuantity ?? "0"),
  });
  const update = (key: keyof typeof form, value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numericFields = ["currentStock", "minStock", "safetyStock", "avgDailyConsumption", "incomingQuantity", "supplierLeadTimeDays"] as const;
    if (!form.name.trim() || !form.strength.trim() || !form.batch.trim() || !form.expiryDate || !form.supplier.trim()) {
      setError("Complete all required fields before saving.");
      return;
    }
    if (numericFields.some((key) => !Number.isFinite(Number(form[key])) || Number(form[key]) < 0)) {
      setError("Stock, consumption, and reserve values must be valid non-negative numbers.");
      return;
    }
    const wholeUnitFields = ["currentStock", "minStock", "safetyStock", "incomingQuantity"] as const;
    if (wholeUnitFields.some((key) => !Number.isInteger(Number(form[key])))) {
      setError("Stock, minimum, reserve, and incoming quantities must be whole units.");
      return;
    }
    if (Number(form.avgDailyConsumption) <= 0) {
      setError("Average daily consumption must be greater than zero.");
      return;
    }
    const centerName = centers.find(([id]) => id === form.centerId)?.[1];
    if (!centerName) {
      setError("Choose a healthcare centre.");
      return;
    }
    const normalizedName = form.name.trim().toLowerCase();
    const duplicateBatch = inventory.some(
      (entry) =>
        entry.id !== item?.id &&
        entry.centerId === form.centerId &&
        entry.genericName.toLowerCase() === normalizedName &&
        entry.strength.toLowerCase() === form.strength.trim().toLowerCase() &&
        entry.batch.toLowerCase() === form.batch.trim().toLowerCase(),
    );
    if (duplicateBatch) {
      setError("This medicine, strength, and batch already exist at that centre.");
      return;
    }
    const enteredDailyConsumption = Number(form.avgDailyConsumption);
    const history =
      item && item.history.length
        ? [...item.history.slice(-7), enteredDailyConsumption * 7]
        : [];
    const averageDailyConsumption = history.length
      ? history.reduce((total, weeklyTotal) => total + weeklyTotal, 0) /
        history.length /
        7
      : enteredDailyConsumption;
    onSave({
      id: item?.id ?? makeId("medicine"),
      name: form.name.trim(),
      genericName: form.name.trim().toLowerCase(),
      category: form.category,
      strength: form.strength.trim(),
      batch: form.batch.trim(),
      expiryDate: form.expiryDate,
      centerId: form.centerId,
      centerName,
      currentStock: Number(form.currentStock),
      minStock: Number(form.minStock),
      safetyStock: Number(form.safetyStock),
      avgDailyConsumption: averageDailyConsumption,
      supplier: form.supplier.trim(),
      supplierLeadTimeDays: Number(form.supplierLeadTimeDays),
      expectedDeliveryDate: form.expectedDeliveryDate || null,
      incomingQuantity: Number(form.incomingQuantity),
      history,
    });
  }

  const input = (key: keyof typeof form, label: string, type = "text", required = true) => (
    <label className="field">
      <span>{label}{required && <i> *</i>}</span>
      <input
        type={type}
        value={form[key]}
        onChange={(event) => update(key, event.target.value)}
        required={required}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? (["currentStock", "minStock", "safetyStock", "incomingQuantity"].includes(key) ? "1" : "any") : undefined}
      />
    </label>
  );

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="medicine-form-title">
        <div className="modal-heading">
          <div><span className="eyebrow">Inventory management</span><h2 id="medicine-form-title">{item ? "Edit medicine" : "Add medicine"}</h2></div>
          <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button>
        </div>
        <form className="medicine-form" onSubmit={submit}>
          <div className="form-grid">
            {input("name", "Medicine name")}
            <label className="field"><span>Category *</span><select value={form.category} onChange={(event) => update("category", event.target.value)}>{["Antibiotic", "Analgesic", "Diabetes care", "Respiratory", "Rehydration", "Supplement", "Other"].map((category) => <option key={category}>{category}</option>)}</select></label>
            {input("strength", "Strength")}
            {input("batch", "Batch number")}
            {input("expiryDate", "Expiry date", "date")}
            <label className="field"><span>Healthcare centre *</span><select value={form.centerId} onChange={(event) => update("centerId", event.target.value)}>{centers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            {input("currentStock", "Current stock", "number")}
            {input("minStock", "Minimum stock", "number")}
            {input("safetyStock", "Safety reserve", "number")}
            {input("avgDailyConsumption", "Avg. daily use", "number")}
            {input("supplier", "Supplier")}
            {input("supplierLeadTimeDays", "Supplier lead time (days)", "number")}
            {input("expectedDeliveryDate", "Expected delivery", "date", false)}
            {input("incomingQuantity", "Incoming quantity", "number", false)}
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary"><Check size={16} />Save medicine</button></div>
        </form>
      </section>
    </div>
  );
}

export default function MedipulseApp() {
  const { data, setData, storageError, setStorageError } = useWorkspaceData();
  const [view, setView] = useState<View>("overview");
  const [today, setToday] = useState<Date | null>(null);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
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
    { role: "assistant", text: "Hi Alex, I’m Pulse. I can help you spot stock risks, compare centre inventory, and plan replenishment using the data in this workspace. What would you like to know?" },
  ]);
  const assessmentDate = today ?? FALLBACK_ASSESSMENT_DATE;
  const assessments = useMemo(
    () => new Map(data.inventory.map((item) => [item.id, assessStockout(item, data.safetyDays, assessmentDate)])),
    [data.inventory, data.safetyDays, assessmentDate],
  );
  const centers = useMemo(
    () => Array.from(new Map(data.inventory.map((item) => [item.centerId, item.centerName])).entries()),
    [data.inventory],
  );
  const allWarnings = useMemo(() => {
    const recordsByItem = new Map(data.alerts.map((alert) => [alert.itemId, alert]));
    return data.inventory
      .map((item) => ({ item, assessment: assessments.get(item.id)!, record: recordsByItem.get(item.id) }))
      .filter(({ assessment }) => assessment.risk !== "low")
      .sort((a, b) => ["critical", "high", "medium", "low"].indexOf(a.assessment.risk) - ["critical", "high", "medium", "low"].indexOf(b.assessment.risk));
  }, [data.inventory, data.alerts, assessments]);
  const activeAlerts = useMemo(
    () => allWarnings.filter(({ record }) => record?.status !== "resolved"),
    [allWarnings],
  );
  const recommendations = useMemo(
    () => getRedistributionRecommendations(data.inventory, data.safetyDays, assessmentDate),
    [data.inventory, data.safetyDays, assessmentDate],
  );
  const selectedForecast = data.inventory.find((item) => item.id === forecastItemId) ?? data.inventory[0];
  const criticalCount = activeAlerts.filter(({ assessment }) => assessment.risk === "critical").length;
  const riskCount = allWarnings.length;
  const uniqueMedicineCount = new Set(data.inventory.map((item) => `${item.genericName}|${item.strength}`)).size;
  const chartHistory = HISTORY_LABELS.map((week, index) => ({
    week,
    consumption: data.inventory.reduce((sum, item) => sum + (item.history[index] ?? item.avgDailyConsumption * 7), 0),
  }));
  const previousConsumption = chartHistory.slice(0, 4).reduce((sum, entry) => sum + entry.consumption, 0);
  const recentConsumption = chartHistory.slice(4).reduce((sum, entry) => sum + entry.consumption, 0);
  const consumptionChange =
    previousConsumption > 0
      ? ((recentConsumption - previousConsumption) / previousConsumption) * 100
      : null;
  const inventoryBars = [
    { name: "Healthy", count: data.inventory.filter((item) => assessments.get(item.id)?.risk === "low").length, fill: "#23a785" },
    { name: "Watch", count: data.inventory.filter((item) => assessments.get(item.id)?.risk === "medium").length, fill: "#e7a847" },
    { name: "At risk", count: data.inventory.filter((item) => ["high", "critical"].includes(assessments.get(item.id)?.risk ?? "")).length, fill: "#d96369" },
  ];
  const filteredInventory = data.inventory
    .filter((item) => {
      const risk = assessments.get(item.id)?.risk;
      const query = search.trim().toLowerCase();
      const matchesQuery = !query || [item.name, item.genericName, item.category, item.strength, item.batch, item.centerName].some((value) => value.toLowerCase().includes(query));
      const matchesRisk = inventoryFilter === "all" || risk === inventoryFilter;
      const matchesCenter = centerFilter === "all" || item.centerId === centerFilter;
      return matchesQuery && matchesRisk && matchesCenter;
    })
    .sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "stock") return a.currentStock - b.currentStock;
      if (sortBy === "expiry") return a.expiryDate.localeCompare(b.expiryDate);
      return ["critical", "high", "medium", "low"].indexOf(assessments.get(a.id)!.risk) - ["critical", "high", "medium", "low"].indexOf(assessments.get(b.id)!.risk);
    });

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setToday(new Date()));
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setView("inventory");
        window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label="Search inventory"]')?.focus());
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleShortcut);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function openForm(item?: InventoryItem) {
    setEditingItem(item ?? null);
    setFormOpen(true);
  }

  function saveItem(item: InventoryItem) {
    const exists = data.inventory.some((entry) => entry.id === item.id);
    setData((previous) => ({
      ...previous,
      inventory: exists
        ? previous.inventory.map((entry) => entry.id === item.id ? item : entry)
        : [item, ...previous.inventory],
    }));
    setFormOpen(false);
    setToast(exists ? "Medicine record updated." : "Medicine added to inventory.");
  }

  function deleteItem(item: InventoryItem) {
    if (!window.confirm(`Delete ${item.name} at ${item.centerName}? This cannot be undone.`)) return;
    setData((previous) => ({
      ...previous,
      inventory: previous.inventory.filter((entry) => entry.id !== item.id),
      alerts: previous.alerts.filter((alert) => alert.itemId !== item.id),
    }));
    setToast(`${item.name} was removed from inventory.`);
  }

  function updateAlert(itemId: string, status: AlertStatus) {
    setData((previous) => {
      const existing = previous.alerts.find((alert) => alert.itemId === itemId);
      const updated: AlertRecord = existing
        ? { ...existing, status }
        : { id: makeId("alert"), itemId, status, createdAt: new Date().toISOString().slice(0, 10) };
      return {
        ...previous,
        alerts: existing
          ? previous.alerts.map((alert) => alert.itemId === itemId ? updated : alert)
          : [updated, ...previous.alerts],
      };
    });
    setToast(status === "resolved" ? "Alert marked as resolved." : "Alert acknowledged.");
  }

  function recordTransfer(recommendationId: string) {
    let message = "Transfer no longer available or blocked by expiry/transport rules.";
    setData((previous) => {
      const applied = applyRedistributionTransfer(
        previous.inventory,
        recommendationId,
        previous.safetyDays,
        assessmentDate,
      );
      if (!applied) return previous;

      const { recommendation } = applied;
      const donor = previous.inventory.find((item) => item.id === recommendation.from.id);
      const receiver = previous.inventory.find((item) => item.id === recommendation.to.id);
      if (!donor || !receiver) return previous;
      const transfer: TransferRecord = {
        id: makeId("transfer"),
        itemId: receiver.id,
        itemName: recommendation.itemName,
        fromCenterId: donor.centerId,
        fromCenterName: donor.centerName,
        toCenterId: receiver.centerId,
        toCenterName: receiver.centerName,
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
      };
      message = `${recommendation.quantity} units proposed for transfer to ${receiver.centerName}.`;
      return {
        ...previous,
        transfers: [transfer, ...previous.transfers],
      };
    });
    setToast(message);
  }

  function decideTransfer(transfer: TransferRecord, decision: "approved" | "rejected") {
    if (!window.confirm(`Confirm ${decision === "approved" ? "approval" : "rejection"} of this proposed transfer?`)) return;
    setData((previous) => {
      if (decision === "approved") {
        const result = approveTransfer(
          previous.inventory,
          transfer,
          previous.transfers,
          "Alex Morgan",
          assessmentDate,
        );
        if (!result.changed || !result.transfer) return previous;
        return {
          ...previous,
          inventory: result.inventory,
          transfers: previous.transfers.map((entry) =>
            entry.id === transfer.id ? result.transfer! : entry,
          ),
        };
      }
      const rejected = rejectTransfer(transfer, previous.transfers, "Alex Morgan", assessmentDate);
      if (!rejected) return previous;
      return {
        ...previous,
        transfers: previous.transfers.map((entry) =>
          entry.id === transfer.id ? rejected : entry,
        ),
      };
    });
    setToast(decision === "approved" ? "Transfer approved; stock balances updated." : "Transfer proposal rejected.");
  }

  function askAssistant(question: string) {
    const query = sanitiseQuestion(question);
    if (!query) return;
    const lower = query.toLowerCase();
    let response: string;
    if (/\b(dose|dosage|prescrib|treat|symptom|diagnos|take this|clinical)\b/.test(lower)) {
      response = "I can only help with inventory operations, not clinical or prescribing advice. Please consult a qualified healthcare professional for care decisions.";
    } else {
      const mentionedCenters = centers.filter(([, name]) =>
        name.toLowerCase().split(/[\s-]+/).some((part) => part.length > 4 && lower.includes(part)),
      );
      const mentionsMedicine = data.inventory.some((item) =>
        [item.name, item.genericName, item.category, item.strength].some((value) => lower.includes(value.toLowerCase())),
      );
      const matching = data.inventory.filter((item) => {
        const matchesCenter = !mentionedCenters.length || mentionedCenters.some(([id]) => id === item.centerId);
        const matchesMedicine = [item.name, item.genericName, item.category, item.strength].some((value) => lower.includes(value.toLowerCase()));
        return matchesCenter && (mentionsMedicine ? matchesMedicine : mentionedCenters.length > 0);
      });
      if (/\b(transfer|redistribut|donor|surplus)\b/.test(lower)) {
        const options = recommendations.slice(0, 3);
        response = options.length
          ? `I found ${recommendations.length} safe transfer option${recommendations.length === 1 ? "" : "s"}. ${options.map((entry) => `${entry.itemName}: ${entry.quantity} units from ${entry.from.centerName} to ${entry.to.centerName}; ${entry.explanation}`).join(" ")}`
          : "There are no safe redistribution options right now. Donor stock is protected by each centre’s minimum and safety reserve.";
      } else if (matching.length) {
        response = matching.slice(0, 4).map((item) => {
          const assessment = assessments.get(item.id)!;
          const delivery = item.expectedDeliveryDate
            ? `${item.incomingQuantity} incoming units, ${assessment.deliveryOverdue ? "delivery overdue" : `due ${formatDate(item.expectedDeliveryDate)}`}`
            : "no delivery scheduled";
          return `${item.name} (${item.strength}, batch ${item.batch}) at ${item.centerName}: ${item.currentStock} units, ${assessment.daysRemaining === Infinity ? "no recent consumption recorded" : `${formatStockCover(assessment.daysRemaining)} of stock`}, ${riskLabel(assessment.risk).toLowerCase()} risk. Expires ${formatDate(item.expiryDate)}. Supplier: ${item.supplier}; ${delivery}. ${assessment.reason} Suggested order: ${assessment.recommendedQuantity} units.`;
        }).join(" ");
      } else if (/\b(expir\w*|expiry|batch)\b/.test(lower)) {
        const upcoming = data.inventory
          .map((item) => ({ item, days: daysUntilDate(assessmentDate, item.expiryDate) }))
          .filter(({ days }) => days <= 90)
          .sort((a, b) => a.days - b.days)
          .slice(0, 5);
        response = upcoming.length
          ? `Batches expiring within 90 days: ${upcoming.map(({ item, days }) => `${item.name} at ${item.centerName} (batch ${item.batch}) ${days < 0 ? `expired ${Math.abs(days)} days ago` : days === 0 ? "expires today" : `expires in ${days} days`}`).join("; ")}.`
          : "No inventory batches are recorded as expiring within the next 90 days.";
      } else if (/\b(delivery|deliveries|supplier|incoming)\b/.test(lower)) {
        const incoming = data.inventory
          .filter((item) => item.expectedDeliveryDate)
          .sort((a, b) => a.expectedDeliveryDate!.localeCompare(b.expectedDeliveryDate!))
          .slice(0, 5);
        response = incoming.length
          ? `Scheduled inbound supply: ${incoming.map((item) => `${item.name} at ${item.centerName}: ${item.incomingQuantity} units from ${item.supplier}, ${assessments.get(item.id)?.deliveryOverdue ? "overdue" : `due ${formatDate(item.expectedDeliveryDate)}`}`).join("; ")}.`
          : "There are no scheduled deliveries in the current inventory records.";
      } else if (/\b(critical|risk|short|stockout|alert|low stock)\b/.test(lower)) {
        const top = activeAlerts.slice(0, 4);
        response = top.length
          ? `There are ${activeAlerts.length} active stock warnings. ${top.map(({ item, assessment }) => `${item.name} at ${item.centerName} is ${assessment.risk} risk (${assessment.reason})`).join("; ")}. These are inventory estimates unless recorded stock is zero.`
          : "No active stock warnings are currently calculated from this workspace.";
      } else if (/\b(how many|total|count|tracked|centres|centers)\b/.test(lower)) {
        response = `This workspace tracks ${uniqueMedicineCount} medicine types across ${centers.length} healthcare centres and ${data.inventory.length} centre-level stock records. ${activeAlerts.length} records currently need attention.`;
      } else {
        response = "I can answer questions about current stock, expiry and delivery dates, risk estimates, recommended order quantities, and safe transfers. Try asking “Which medicines are at risk?” or name a medicine and centre. My answers are rule-based and use only this workspace’s saved inventory.";
      }
    }
    setChatMessages((messages) =>
      [
        ...messages,
        { role: "user" as const, text: query },
        { role: "assistant" as const, text: response },
      ].slice(-30),
    );
    setChatInput("");
  }

  const forecastData = selectedForecast
    ? [
        ...selectedForecast.history.map((consumption, index) => ({ week: HISTORY_LABELS[index], actual: consumption, forecast: undefined as number | undefined })),
        ...[1, 2, 3, 4].map((week) => ({
          week: `+${week} wk`,
          actual: undefined as number | undefined,
          forecast: Math.round(getAverageDailyConsumption(selectedForecast) * 7 * (1 + data.seasonalAdjustment / 100) * (1 + week * 0.015)),
        })),
      ]
    : [];
  const forecastWeekly = selectedForecast
    ? Math.round(getAverageDailyConsumption(selectedForecast) * 7 * (1 + data.seasonalAdjustment / 100))
    : 0;
  const currentNav = navigation.find((item) => item.id === view)!;
  const greeting = assessmentDate.getHours() < 12
    ? "Good morning"
    : assessmentDate.getHours() < 18
      ? "Good afternoon"
      : "Good evening";

  function renderOverview() {
    return (
      <>
        <section className="stats-grid">
          <StatCard label="Medicine types" value={uniqueMedicineCount} detail={`${data.inventory.length} centre-level records`} icon={Pill} tone="blue" />
          <StatCard label="Healthcare centres" value={centers.length} detail="Connected in this workspace" icon={MapPin} tone="violet" />
          <StatCard label="Critical stock alerts" value={criticalCount} detail={criticalCount ? "Needs immediate attention" : "No critical items"} icon={CircleAlert} tone="red" />
          <StatCard label="Medicines at risk" value={riskCount} detail={`${activeAlerts.length} active warnings`} icon={TrendingDown} tone="amber" />
        </section>

        <section className="chart-grid">
          <article className="surface-card chart-card">
            <div className="card-title-row"><div><h3>Consumption overview</h3><p>Weekly units dispensed across all centres</p></div><button className="select-button" onClick={() => setView("forecast")}>Last 8 weeks <ChevronDown size={14} /></button></div>
            <div className="chart-key"><span><i className="key-blue" />Total consumption</span><span className={`chart-caption ${consumptionChange !== null && consumptionChange < 0 ? "chart-caption-negative" : ""}`}>{consumptionChange === null ? "No previous consumption baseline" : `${consumptionChange > 0 ? "+" : ""}${consumptionChange.toFixed(1)}% vs previous 4 weeks`}</span></div>
            <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartHistory} margin={{ top: 10, right: 6, left: -20, bottom: 0 }}><defs><linearGradient id="consumptionFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4385dc" stopOpacity={0.2} /><stop offset="100%" stopColor="#4385dc" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf0f5" /><XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8791a3" }} interval={0} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8791a3" }} /><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e8ebf1", boxShadow: "0 8px 25px #18243a12" }} /><Area type="monotone" dataKey="consumption" stroke="#4385dc" strokeWidth={2.5} fill="url(#consumptionFill)" activeDot={{ r: 5 }} /></AreaChart></ResponsiveContainer></div>
          </article>
          <article className="surface-card chart-card status-chart-card">
            <div className="card-title-row"><div><h3>Inventory health</h3><p>Current records by stockout risk</p></div><button className="icon-button subtle" aria-label="Inventory health details" onClick={() => setView("inventory")}><MoreHorizontal size={19} /></button></div>
            <div className="chart-area chart-area-short"><ResponsiveContainer width="100%" height="100%"><BarChart data={inventoryBars} margin={{ top: 12, right: 0, left: -24, bottom: 0 }}><CartesianGrid vertical={false} stroke="#edf0f5" /><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8791a3" }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8791a3" }} allowDecimals={false} /><Tooltip cursor={{ fill: "#f6f8fb" }} contentStyle={{ borderRadius: 12, border: "1px solid #e8ebf1" }} />            <Bar dataKey="count" name="Records" radius={[6, 6, 0, 0]}>{inventoryBars.map((entry) => <Cell key={entry.name} fill={entry.fill} />)}</Bar></BarChart></ResponsiveContainer></div>
            <div className="legend-row"><span><i className="legend-dot green" />Healthy {inventoryBars[0].count}</span><span><i className="legend-dot amber" />Watch {inventoryBars[1].count}</span><span><i className="legend-dot red" />At risk {inventoryBars[2].count}</span></div>
          </article>
        </section>

        <section className="lower-grid">
          <article className="surface-card alert-card">
            <div className="card-title-row"><div><h3>Recent stock warnings</h3><p>Items that may need action soon</p></div><button className="text-button" onClick={() => setView("alerts")}>View all <ArrowRight size={14} /></button></div>
            {activeAlerts.slice(0, 4).map(({ item, assessment }) => (
              <button className="warning-row" key={item.id} onClick={() => { setView("inventory"); setSearch(item.name); }}>
                <span className={`warning-icon risk-icon-${assessment.risk}`}><AlertTriangle size={17} /></span>
                <span className="warning-main"><strong>{item.name}</strong><small>{item.centerName} · {assessment.confirmedShortage ? "Recorded stock is zero" : `Est. ${formatStockCover(assessment.daysRemaining)} left`}</small></span>
                <StatusBadge risk={assessment.risk} /><ChevronRight className="row-chevron" size={16} />
              </button>
            ))}
            {!activeAlerts.length && <EmptyState icon={ShieldCheck} title="All clear" detail="No items currently need attention." />}
          </article>
          <article className="surface-card action-card">
            <div className="card-title-row"><div><h3>Recommended actions</h3><p>Priority steps from your live inventory</p></div><span className="action-count">{Math.min(activeAlerts.length, 3)} actions</span></div>
            {activeAlerts.slice(0, 3).map(({ item, assessment }, index) => (
              <div className="action-row" key={item.id}>
                <span className={`action-number ${assessment.risk === "critical" ? "action-number-red" : ""}`}>{String(index + 1).padStart(2, "0")}</span>
                <div className="action-copy"><strong>{assessment.confirmedShortage ? "Arrange emergency replenishment" : assessment.risk === "critical" ? "Contact supplier to expedite" : "Review replenishment options"}</strong><span>{item.name} · order {assessment.recommendedQuantity} units</span></div>
                <button className="icon-button action-go" aria-label={`View ${item.name} alert`} onClick={() => setView("alerts")}><ArrowUpRight size={16} /></button>
              </div>
            ))}
            {!activeAlerts.length && <EmptyState icon={CheckCheck} title="No actions needed" detail="We’ll surface practical next steps here." />}
            <button className="assistant-prompt" onClick={() => setView("assistant")}><span className="prompt-spark"><Sparkles size={16} /></span><span><strong>Need a quick answer?</strong><small>Ask Pulse about your stock levels</small></span><ArrowRight size={16} /></button>
          </article>
        </section>
      </>
    );
  }

  function renderInventory() {
    return (
      <section className="surface-card table-card">
        <div className="table-toolbar">
          <div className="filter-group">
            <label className="search-field"><Search size={16} /><input aria-label="Search inventory" placeholder="Search medicines, batches…" value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label>
            <label className="filter-select"><Filter size={15} /><select aria-label="Filter by risk" value={inventoryFilter} onChange={(event) => setInventoryFilter(event.target.value)}><option value="all">All stock levels</option>{(["critical", "high", "medium", "low"] as RiskLevel[]).map((risk) => <option value={risk} key={risk}>{riskLabel(risk)} risk</option>)}</select></label>
            <label className="filter-select center-select"><MapPin size={15} /><select aria-label="Filter by healthcare centre" value={centerFilter} onChange={(event) => setCenterFilter(event.target.value)}><option value="all">All centres</option>{centers.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>
          </div>
          <label className="sort-select">Sort by <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="risk">Risk level</option><option value="name">Name</option><option value="stock">Lowest stock</option><option value="expiry">Expiry date</option></select><ChevronDown size={14} /></label>
        </div>
        <div className="table-scroll"><table className="inventory-table"><caption className="sr-only">Medicine inventory records</caption><thead><tr><th scope="col">Medicine</th><th scope="col">Centre</th><th scope="col">Stock level</th><th scope="col">Daily use</th><th scope="col">Est. cover</th><th scope="col">Expiry</th><th scope="col">Risk</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {filteredInventory.map((item) => {
            const assessment = assessments.get(item.id)!;
            return <tr key={item.id}>
              <td><div className="medicine-cell"><span className={`medicine-symbol ${assessment.risk === "critical" || assessment.risk === "high" ? "medicine-symbol-risk" : ""}`}><Pill size={16} /></span><span><strong>{item.name}</strong><small>{item.strength} · Batch {item.batch}</small></span></div></td>
              <td><span className="table-center">{item.centerName}</span></td>
              <td><div className="stock-cell"><div className="stock-meter"><span className={`stock-fill fill-${assessment.risk}`} style={{ width: `${stockPercent(item)}%` }} /></div><span className="stock-number">{item.currentStock}<small> / {item.minStock} min</small></span></div></td>
              <td>{formatDailyUse(getAverageDailyConsumption(item))}<span className="muted-suffix"> / day</span></td>
              <td><strong className={assessment.daysRemaining <= data.safetyDays ? "cover-warning" : ""}>{formatStockCover(assessment.daysRemaining)}</strong></td>
              <td>{formatDate(item.expiryDate)}</td>
              <td><StatusBadge risk={assessment.risk} /></td>
              <td><div className="row-actions"><button className="icon-button" aria-label={`Edit ${item.name}`} onClick={() => openForm(item)}><Settings2 size={16} /></button><button className="icon-button" aria-label={`Delete ${item.name}`} onClick={() => deleteItem(item)}><X size={16} /></button></div></td>
            </tr>;
          })}
          {!filteredInventory.length && <tr><td colSpan={8}><EmptyState icon={Search} title="No medicines found" detail="Try changing your search or filters." /></td></tr>}
        </tbody></table></div>
        <div className="table-footer"><span>Showing <strong>{filteredInventory.length}</strong> of <strong>{data.inventory.length}</strong> inventory records</span><span><span className="footer-dot" /> Saved in this browser</span></div>
      </section>
    );
  }

  function renderAlerts() {
    const filteredAlerts = allWarnings.filter(({ assessment, record }) => {
      const status = record?.status ?? "open";
      const matchesStatus = alertFilter === "active" ? status !== "resolved" : status === alertFilter;
      const matchesSeverity = alertSeverityFilter === "all" || assessment.risk === alertSeverityFilter;
      return matchesStatus && matchesSeverity;
    });
    return (
      <>
        <section className="alert-summary-grid">
          <div className="alert-summary"><span className="summary-icon summary-red"><CircleAlert size={18} /></span><div><small>Critical</small><strong>{activeAlerts.filter(({ assessment }) => assessment.risk === "critical").length}</strong></div></div>
          <div className="alert-summary"><span className="summary-icon summary-orange"><AlertTriangle size={18} /></span><div><small>High risk</small><strong>{activeAlerts.filter(({ assessment }) => assessment.risk === "high").length}</strong></div></div>
          <div className="alert-summary"><span className="summary-icon summary-yellow"><Clock3 size={18} /></span><div><small>Needs review</small><strong>{activeAlerts.filter(({ assessment }) => assessment.risk === "medium").length}</strong></div></div>
        </section>
        <section className="surface-card alert-list-card">
          <div className="card-title-row alert-list-heading"><div><h3>Stock warning inbox</h3><p>Estimates are based on recent consumption, safety stock, and scheduled deliveries.</p></div><div className="alert-filters"><label className="filter-select"><Filter size={15} /><select aria-label="Filter by severity" value={alertSeverityFilter} onChange={(event) => setAlertSeverityFilter(event.target.value)}><option value="all">All severities</option><option value="critical">Critical</option><option value="high">High risk</option><option value="medium">Medium risk</option></select></label><label className="filter-select"><select aria-label="Filter alerts by status" value={alertFilter} onChange={(event) => setAlertFilter(event.target.value)}><option value="active">Active alerts</option><option value="acknowledged">Acknowledged</option><option value="resolved">Resolved</option></select></label></div></div>
          {filteredAlerts.map(({ item, assessment, record }) => (
            <article className={`alert-detail-row alert-${assessment.risk}`} key={item.id}>
              <span className={`warning-icon risk-icon-${assessment.risk}`}><AlertTriangle size={18} /></span>
              <div className="alert-detail-main"><div className="alert-detail-title"><strong>{item.name}</strong><StatusBadge risk={assessment.risk} />{assessment.confirmedShortage ? <span className="confirmed-label">Confirmed stockout</span> : <span className="estimate-label">Estimate</span>}</div><p>{assessment.reason}</p><div className="alert-meta"><span><MapPin size={13} />{item.centerName}</span><span><Package size={13} />{item.currentStock} units on hand</span><span><Truck size={13} />{item.expectedDeliveryDate ? `${item.incomingQuantity} incoming · ${assessment.deliveryOverdue ? "Overdue" : formatDate(item.expectedDeliveryDate)}` : "No delivery scheduled"}</span><span><CalendarDays size={13} />Stockout estimate: {assessment.estimatedStockoutDate ? formatDate(assessment.estimatedStockoutDate) : "Unavailable"}</span></div><div className="alert-recommendation"><Lightbulb size={15} /><span><strong>{assessment.urgency}.</strong> Suggested replenishment: {assessment.recommendedQuantity} units.</span></div></div>
              <div className="alert-actions">{record?.status === "resolved" ? <span className="acknowledged-label"><CheckCircle2 size={14} /> Resolved</span> : <>{record?.status === "acknowledged" ? <span className="acknowledged-label"><Check size={14} /> Acknowledged</span> : <button className="button button-quiet button-small" onClick={() => updateAlert(item.id, "acknowledged")}>Acknowledge</button>}<button className="button button-primary button-small" onClick={() => updateAlert(item.id, "resolved")}><CheckCircle2 size={14} />Resolve</button></>}</div>
            </article>
          ))}
          {!filteredAlerts.length && <EmptyState icon={ShieldCheck} title="Nothing in this view" detail="There are no alerts matching this status filter." />}
          <div className="estimate-note"><CircleAlert size={14} /><span>Stockout dates and risk levels are estimates, not confirmed shortages. A zero recorded stock balance is shown separately as a confirmed stockout.</span></div>
        </section>
      </>
    );
  }

  function renderRedistribution() {
    return (
      <>
        <section className="redistribution-intro"><div className="redistribution-icon"><ArrowLeftRight size={20} /></div><div><strong>Move stock where it can make the biggest difference.</strong><p>Recommendations only use transferable surplus after protecting each donor centre’s minimum and safety reserve.</p></div><span className="reserve-chip"><ShieldCheck size={14} /> Reserves protected</span></section>
        <section className="transfer-grid">
          {recommendations.map((recommendation) => (
            <article className="surface-card transfer-card" key={recommendation.id}>
              <div className="transfer-card-top"><div className="transfer-medicine-icon"><Pill size={17} /></div><div className="transfer-title"><strong>{recommendation.itemName}</strong><span>{recommendation.strength}</span></div><span className="transfer-units">{recommendation.quantity}<small> units</small></span></div>
              <div className="route-line"><div className="route-stop"><span className="route-dot donor" /><div><small>Donor centre</small><strong>{recommendation.from.centerName}</strong></div></div><div className="route-arrow"><ArrowRight size={15} /></div><div className="route-stop"><span className="route-dot receiver" /><div><small>Receiving centre</small><strong>{recommendation.to.centerName}</strong></div></div></div>
              <div className="transfer-insight"><Lightbulb size={15} /><p>{recommendation.explanation}</p></div>
              <div className="transfer-card-footer"><span><ShieldCheck size={14} /> Donor retains {recommendation.from.currentStock - recommendation.quantity} units · {recommendation.distanceKm} km · {recommendation.transitDays} day(s)</span><button className="button button-primary button-small" onClick={() => recordTransfer(recommendation.id)}>Propose transfer <ArrowRight size={14} /></button></div>
            </article>
          ))}
          {!recommendations.length && <div className="surface-card empty-transfer"><EmptyState icon={CheckCircle2} title="No safe transfers needed" detail="There are no current shortages with a matching donor that has transferable surplus." /></div>}
        </section>
        <section className="surface-card transfer-history-card"><div className="card-title-row"><div><h3>Recent simulated transfers</h3><p>Transfer records update both centres’ available inventory.</p></div><span className="action-count">{data.transfers.length} recorded</span></div>
          {data.transfers.length ? data.transfers.slice(0, 5).map((transfer) => <div className="history-transfer-row" key={transfer.id}><span className="history-transfer-icon"><ArrowLeftRight size={16} /></span><span><strong>{transfer.quantity} × {transfer.itemName}</strong><small>{transfer.fromCenterName} → {transfer.toCenterName}</small><small>Status: {transfer.status}{transfer.decidedBy ? ` · ${transfer.decidedBy}` : ""}</small></span>{transfer.status === "proposed" ? <div className="row-actions"><button className="button button-primary button-small" onClick={() => decideTransfer(transfer, "approved")}>Approve</button><button className="button button-quiet button-small" onClick={() => decideTransfer(transfer, "rejected")}>Reject</button></div> : <time>{formatDate(transfer.decidedAt ?? transfer.createdAt)}</time>}</div>) : <EmptyState icon={ArrowLeftRight} title="No transfer proposals yet" detail="Choose a recommendation above to create a proposed stock transfer." />}
        </section>
      </>
    );
  }

  function renderForecast() {
    return (
      <>
        <section className="forecast-controls surface-card">
          <div className="forecast-select-wrap"><span className="eyebrow">Forecasting for</span><label className="forecast-select"><Pill size={17} /><select aria-label="Select medicine to forecast" value={selectedForecast?.id ?? ""} onChange={(event) => setForecastItemId(event.target.value)}>{data.inventory.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.centerName}</option>)}</select><ChevronDown size={15} /></label></div>
          <div className="forecast-adjustments">
            <div className="seasonal-control"><label htmlFor="seasonality">Seasonal demand adjustment <strong>{data.seasonalAdjustment > 0 ? "+" : ""}{data.seasonalAdjustment}%</strong></label><div className="range-wrap"><span>−25%</span><input id="seasonality" type="range" min="-25" max="35" step="1" value={data.seasonalAdjustment} onChange={(event) => setData((previous) => ({ ...previous, seasonalAdjustment: Number(event.target.value) }))} /><span>+35%</span></div></div>
            <div className="seasonal-control"><label htmlFor="safety-days">Safety stock cover <strong>{data.safetyDays} days</strong></label><div className="range-wrap"><span>3 days</span><input id="safety-days" type="range" min="3" max="30" step="1" value={data.safetyDays} onChange={(event) => setData((previous) => ({ ...previous, safetyDays: Number(event.target.value) }))} /><span>30 days</span></div></div>
          </div>
        </section>
        {selectedForecast ? <>
          <section className="forecast-metric-grid"><StatCard label="Average daily use" value={`${formatDailyUse(getAverageDailyConsumption(selectedForecast))} units`} detail={`at ${selectedForecast.centerName}`} icon={Activity} tone="blue" /><StatCard label="Expected weekly demand" value={`${forecastWeekly} units`} detail={`with ${data.seasonalAdjustment}% seasonal adjustment`} icon={TrendingUp} tone="violet" /><StatCard label="Current stock cover" value={formatStockCover(assessments.get(selectedForecast.id)?.daysRemaining ?? 0)} detail={`Next delivery ${selectedForecast.expectedDeliveryDate ? formatDate(selectedForecast.expectedDeliveryDate) : "not scheduled"}`} icon={Boxes} tone="amber" /></section>
          <section className="surface-card forecast-chart-card"><div className="card-title-row"><div><h3>Historical and projected demand</h3><p>{selectedForecast.name} · {selectedForecast.centerName} · weekly units</p></div><span className="forecast-legend"><i className="key-blue" /> Actual <i className="key-violet" /> Forecast</span></div><div className="forecast-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={forecastData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}><CartesianGrid vertical={false} stroke="#edf0f5" /><XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8791a3" }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8791a3" }} /><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e8ebf1" }} /><Line type="monotone" dataKey="actual" name="Actual" stroke="#4385dc" strokeWidth={2.5} dot={{ r: 3, fill: "#4385dc" }} connectNulls /><Line type="monotone" dataKey="forecast" name="Forecast" stroke="#7b73da" strokeWidth={2.5} strokeDasharray="5 5" dot={{ r: 3, fill: "#7b73da" }} connectNulls /></LineChart></ResponsiveContainer></div><div className="forecast-assumption"><span className="assumption-icon"><Lightbulb size={16} /></span><div><strong>How this forecast works</strong><p>Uses the eight stored weekly consumption observations, current average daily usage, and your seasonal adjustment. The projection assumes a small 1.5% week-over-week trend; it is a planning estimate, not a clinical recommendation.</p></div></div></section>
        </> : <EmptyState icon={Activity} title="No inventory to forecast" detail="Add a medicine record to see demand projections." />}
      </>
    );
  }

  function renderExpiry() {
    const expiring = data.inventory
      .map((item) => ({ item, assessment: assessExpiry(item, assessmentDate) }))
      .filter(({ assessment }) => assessment.status !== "ok")
      .sort((a, b) => a.assessment.daysToExpiry - b.assessment.daysToExpiry);
    return (
      <section className="surface-card table-card">
        <div className="table-scroll">
          <table className="inventory-table">
            <caption className="sr-only">Medicine batches approaching expiry</caption>
            <thead>
              <tr>
                <th scope="col">Medicine</th>
                <th scope="col">Centre</th>
                <th scope="col">Expiry</th>
                <th scope="col">At-risk units</th>
                <th scope="col">Recommended action</th>
              </tr>
            </thead>
            <tbody>
              {expiring.map(({ item, assessment }) => (
                <tr key={item.id}>
                  <td><strong>{item.name}</strong><small> · Batch {item.batch}</small></td>
                  <td>{item.centerName}</td>
                  <td>{assessment.status === "expired" ? "Expired" : `${assessment.daysToExpiry} days`}</td>
                  <td>{assessment.atRiskUnits}</td>
                  <td>{assessment.recommendedAction}</td>
                </tr>
              ))}
              {!expiring.length && <tr><td colSpan={5}><EmptyState icon={ShieldCheck} title="No expiry risks" detail="No batches are expired or inside the warning window." /></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  function renderProcurement() {
    const plans = data.inventory.map((item) => ({
      item,
      plan: planProcurement(item, data.safetyDays, assessmentDate),
    })).sort((a, b) => a.plan.reorderByDate.localeCompare(b.plan.reorderByDate));
    return (
      <section className="surface-card table-card">
        <div className="table-scroll">
          <table className="inventory-table">
            <caption className="sr-only">Lead-time-aware procurement plan</caption>
            <thead>
              <tr>
                <th scope="col">Medicine</th>
                <th scope="col">Centre</th>
                <th scope="col">Reorder by</th>
                <th scope="col">Order quantity</th>
                <th scope="col">Lead time</th>
                <th scope="col">Urgency</th>
              </tr>
            </thead>
            <tbody>
              {plans.map(({ item, plan }) => (
                <tr key={item.id}>
                  <td><strong>{item.name}</strong><small> · {item.batch}</small></td>
                  <td>{item.centerName}</td>
                  <td>{formatDate(plan.reorderByDate)}</td>
                  <td>{plan.orderQuantity} units</td>
                  <td>{plan.leadTimeDays} days</td>
                  <td>{plan.urgency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  function renderAssistant() {
    return (
      <section className="assistant-layout">
        <div className="surface-card assistant-chat-card">
          <div className="assistant-chat-heading"><span className="assistant-avatar"><Sparkles size={19} /></span><div><strong>Pulse inventory assistant</strong><small><span className="online-dot" /> Rule-based · uses saved workspace data</small></div><span className="privacy-chip"><ShieldCheck size={13} /> On-device data</span></div>
          <div className="chat-messages" aria-live="polite">
            {chatMessages.map((message, index) => <div className={`chat-message ${message.role === "user" ? "chat-user" : ""}`} key={`${message.role}-${index}`}><span className={`chat-avatar ${message.role === "user" ? "chat-user-avatar" : ""}`}>{message.role === "user" ? "A" : <Sparkles size={15} />}</span><div className="chat-bubble"><span className="chat-sender">{message.role === "user" ? "You" : "Pulse"}</span><p>{message.text}</p></div></div>)}
          </div>
          <form className="chat-form" onSubmit={(event) => { event.preventDefault(); askAssistant(chatInput); }}><input aria-label="Ask the inventory assistant" maxLength={300} value={chatInput} onChange={(event) => setChatInput(event.target.value)} placeholder="Ask about stock, risk, or transfers…" /><button type="submit" className="send-button" aria-label="Send message" disabled={!chatInput.trim()}><Send size={17} /></button></form>
          <div className="chat-disclaimer"><CircleAlert size={13} /> Inventory support only — not for clinical or prescribing advice.</div>
        </div>
        <aside className="assistant-side">
          <div className="surface-card quick-questions"><div className="quick-heading"><MessageCircle size={17} /><strong>Try asking</strong></div>{["Which medicines are at risk?", "Can we transfer any surplus?", "How many centres are tracked?", "Amoxicillin at Riverside"].map((question) => <button key={question} onClick={() => askAssistant(question)}>{question}<ArrowUpRight size={14} /></button>)}</div>
          <div className="assistant-note"><span className="note-spark"><Zap size={16} /></span><strong>Transparent by design</strong><p>Pulse runs locally in your browser. Answers are generated from saved stock levels and explicit rules; no AI service or external API is connected.</p></div>
        </aside>
      </section>
    );
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className={`sidebar ${mobileSidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><span className="brand-mark"><HeartPulse size={22} strokeWidth={2.2} /></span><span>Medi<span>Pulse</span></span><button className="mobile-close icon-button" onClick={() => setMobileSidebarOpen(false)} aria-label="Close navigation"><X size={19} /></button></div>
        <div className="workspace-picker"><div className="workspace-logo">CH</div><span><strong>Community Health</strong><small>Regional network</small></span><ChevronDown size={15} /></div>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">{navigation.map((item) => { const Icon = item.icon; return <button key={item.id} aria-current={view === item.id ? "page" : undefined} className={`nav-item ${view === item.id ? "nav-active" : ""}`} onClick={() => { setView(item.id); setMobileSidebarOpen(false); }}><Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{item.id === "alerts" && activeAlerts.length > 0 && <span className="nav-count">{activeAlerts.length}</span>}</button>; })}</nav>
        <div className="side-label side-centres-label">HEALTHCARE CENTRES</div>
        <div className="centre-list">{centers.map(([id, name], index) => <button key={id} className={`centre-item ${centerFilter === id ? "centre-selected" : ""}`} onClick={() => { setCenterFilter(centerFilter === id ? "all" : id); setView("inventory"); }}><span className={`centre-dot centre-dot-${index % 4}`} />{name}<span className="centre-stock-count">{data.inventory.filter((item) => item.centerId === id).length}</span></button>)}</div>
        <div className="sidebar-bottom"><div className="support-card"><span className="support-icon"><Lightbulb size={17} /></span><strong>Stockout prevention</strong><p>Plan ahead with demand insights and shared inventory.</p><button onClick={() => setView("forecast")}>Explore forecasts <ArrowRight size={13} /></button></div><button className="sidebar-settings" onClick={() => setView("forecast")}><Settings2 size={17} />Forecast settings</button><div className="sidebar-profile"><span className="profile-avatar">AM</span><span><strong>Alex Morgan</strong><small>Inventory manager</small></span><MoreHorizontal size={18} /></div></div>
      </aside>
      {mobileSidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileSidebarOpen(false)} />}
      <main id="main-content" tabIndex={-1} className="main-panel">
        <header className="topbar"><button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setMobileSidebarOpen(true)}><Menu size={20} /></button><div className="breadcrumb"><span>Community Health</span><ChevronRight size={14} /><strong>{currentNav.label}</strong></div><div className="topbar-right"><span className="current-day">{todayLabel(assessmentDate)}</span><button className="icon-button notification-button" aria-label={`${activeAlerts.length} active alerts`} onClick={() => setView("alerts")}><Bell size={18} />{activeAlerts.length > 0 && <i />}</button><span className="top-profile">AM</span></div></header>
        <div className="page-content">
          <div className="page-heading"><div><div className="page-kicker"><span className="live-dot" /> LIVE INVENTORY SNAPSHOT <span className="kicker-divider">·</span> {centers.length} CENTRES</div><h1>{view === "overview" ? `${greeting}, Alex` : currentNav.label}<span className="heading-period">.</span></h1><p>{view === "overview" ? "Here’s what’s happening across your healthcare network today." : view === "inventory" ? "Track on-hand stock, monitor expiry dates, and manage replenishment." : view === "alerts" ? "Clear, actionable early warnings based on your current inventory." : view === "redistribution" ? "Safely rebalance medicines across your healthcare network." : view === "forecast" ? "Understand demand patterns and plan ahead with transparent estimates." : "Ask questions about your saved stock, risk estimates, and transfer options."}</p></div><div className="heading-actions"><span className="sync-status"><span className="live-dot" />Saved locally</span>{view === "inventory" && <button className="button button-primary" onClick={() => openForm()}><Plus size={17} />Add medicine</button>}</div></div>
          {(storageError || toast) && <div className={`notice-banner ${storageError ? "notice-error" : ""}`} role={storageError ? "alert" : "status"}><CircleAlert size={15} /><span>{storageError || toast}</span>{storageError && <button className="icon-button" aria-label="Dismiss storage warning" onClick={() => setStorageError("")}><X size={15} /></button>}</div>}
          {view === "overview" && renderOverview()}
          {view === "inventory" && renderInventory()}
          {view === "alerts" && renderAlerts()}
          {view === "redistribution" && renderRedistribution()}
          {view === "forecast" && renderForecast()}
          {view === "expiry" && renderExpiry()}
          {view === "procurement" && renderProcurement()}
          {view === "assistant" && renderAssistant()}
          <footer className="page-footer"><span><HeartPulse size={14} /> MediPulse <span className="footer-divider">·</span> Better visibility. Fewer stockouts.</span><span>Inventory estimates are for operational planning only.</span></footer>
        </div>
      </main>
      {formOpen && <InventoryForm item={editingItem} inventory={data.inventory} onSave={saveItem} onClose={() => setFormOpen(false)} />}
    </div>
  );
}
