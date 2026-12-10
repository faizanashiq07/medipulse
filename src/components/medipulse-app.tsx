"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { HeartPulse } from "lucide-react";
import { useMedipulse, MedipulseProvider } from "@/hooks/use-medipulse";
import SkipLink from "@/components/layout/SkipLink";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";
import InventoryForm from "@/components/InventoryForm";
import WorkspacePageHeading from "@/components/WorkspacePageHeading";
import TransferProposalDialog from "@/components/TransferProposalDialog";
import InventoryView from "@/components/views/InventoryView";
import AlertsView from "@/components/views/AlertsView";
import RedistributionView from "@/components/views/RedistributionView";
import ExpiryView from "@/components/views/ExpiryView";
import ProcurementView from "@/components/views/ProcurementView";
import AssistantView from "@/components/views/AssistantView";

const ChartLoading = () => (
  <div className="surface-card chart-loading" aria-label="Loading chart" />
);
const OverviewView = dynamic(() => import("@/components/views/OverviewView"), {
  ssr: false,
  loading: ChartLoading,
});
const ForecastView = dynamic(() => import("@/components/views/ForecastView"), {
  ssr: false,
  loading: ChartLoading,
});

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
          <WorkspacePageHeading
            view={view}
            centersCount={centers.length}
            today={today}
            storageError={storageError}
            toast={toast}
            onAddMedicine={() => openForm()}
            onDismissStorageError={() => setStorageError("")}
          />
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
