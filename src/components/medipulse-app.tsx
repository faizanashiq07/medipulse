"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { CircleAlert, HeartPulse, Plus, X } from "lucide-react";
import { useMedipulse, MedipulseProvider } from "@/hooks/use-medipulse";
import { navigation } from "@/components/navigation";
import SkipLink from "@/components/layout/SkipLink";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";
import InventoryForm from "@/components/InventoryForm";
import TransferProposalDialog from "@/components/TransferProposalDialog";
import InventoryView from "@/components/views/InventoryView";
import AlertsView from "@/components/views/AlertsView";
import RedistributionView from "@/components/views/RedistributionView";
import ExpiryView from "@/components/views/ExpiryView";
import ProcurementView from "@/components/views/ProcurementView";
import AssistantView from "@/components/views/AssistantView";

const ChartLoading = () => <div className="surface-card chart-loading" aria-label="Loading chart" />;
const OverviewView = dynamic(() => import("@/components/views/OverviewView"), {
  ssr: false,
  loading: ChartLoading,
});
const ForecastView = dynamic(() => import("@/components/views/ForecastView"), {
  ssr: false,
  loading: ChartLoading,
});

const descriptions = {
  overview: "Here’s what’s happening across your healthcare network today.",
  inventory: "Track on-hand stock, monitor expiry dates, and manage replenishment.",
  alerts: "Clear, actionable early warnings based on your current inventory.",
  redistribution: "Safely rebalance medicines across your healthcare network.",
  forecast: "Understand demand patterns and plan ahead with transparent estimates.",
  expiry: "Find batches at risk and reduce medicine wastage.",
  procurement: "Plan order dates and quantities around demand and supplier lead time.",
  assistant: "Ask questions about stock, expiry, procurement, and proposed transfers.",
};

function WorkspaceContent() {
  const {
    view,
    setView,
    today,
    centers,
    storageError,
    setStorageError,
    toast,
    setToast,
    formOpen,
    setFormOpen,
    editingItem,
    data,
    openForm,
    saveItem,
    pendingDecision,
    setPendingDecision,
    confirmDecision,
  } = useMedipulse();
  const currentNav = navigation.find((entry) => entry.id === view)!;
  const greeting =
    today.getHours() < 12
      ? "Good morning"
      : today.getHours() < 18
        ? "Good afternoon"
        : "Good evening";

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timer);
  }, [toast, setToast]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setView("inventory");
        window.requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>('[aria-label="Search inventory"]')?.focus(),
        );
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [setView]);

  return (
    <div className="app-shell">
      <SkipLink />
      <Sidebar />
      <main id="main-content" tabIndex={-1} className="main-panel">
        <Topbar />
        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="page-kicker">
                <span className="live-dot" /> LIVE INVENTORY SNAPSHOT
                <span className="kicker-divider">·</span> {centers.length} CENTRES
              </div>
              <h1>
                {view === "overview" ? `${greeting}, Alex` : currentNav.label}
                <span className="heading-period">.</span>
              </h1>
              <p>{descriptions[view]}</p>
            </div>
            <div className="heading-actions">
              <span className="sync-status">
                <span className="live-dot" />
                Saved locally
              </span>
              {view === "inventory" && (
                <button className="button button-primary" onClick={() => openForm()}>
                  <Plus size={17} />
                  Add medicine
                </button>
              )}
            </div>
          </div>
          {(storageError || toast) && (
            <div
              className={`notice-banner ${storageError ? "notice-error" : ""}`}
              role={storageError ? "alert" : "status"}
            >
              <CircleAlert size={15} />
              <span>{storageError || toast}</span>
              {storageError && (
                <button
                  className="icon-button"
                  aria-label="Dismiss storage warning"
                  onClick={() => setStorageError("")}
                >
                  <X size={15} />
                </button>
              )}
            </div>
          )}
          {view === "overview" && <OverviewView />}
          {view === "inventory" && <InventoryView />}
          {view === "alerts" && <AlertsView />}
          {view === "redistribution" && <RedistributionView />}
          {view === "forecast" && <ForecastView />}
          {view === "expiry" && <ExpiryView />}
          {view === "procurement" && <ProcurementView />}
          {view === "assistant" && <AssistantView />}
          <footer className="page-footer">
            <span>
              <HeartPulse size={14} /> MediPulse <span className="footer-divider">·</span> Better
              visibility. Fewer stockouts.
            </span>
            <span>Inventory estimates are for operational planning only.</span>
          </footer>
        </div>
      </main>
      {formOpen && (
        <InventoryForm
          item={editingItem}
          inventory={data.inventory}
          onSave={saveItem}
          onClose={() => setFormOpen(false)}
        />
      )}
      <TransferProposalDialog
        pending={pendingDecision}
        onConfirm={confirmDecision}
        onCancel={() => {
          setPendingDecision(null);
        }}
      />
    </div>
  );
}

export default function MedipulseApp() {
  return (
    <MedipulseProvider>
      <WorkspaceContent />
    </MedipulseProvider>
  );
}
