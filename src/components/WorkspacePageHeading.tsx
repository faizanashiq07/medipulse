"use client";

import { CircleAlert, Plus, X } from "lucide-react";
import { navigation } from "@/components/navigation";
import type { AppView } from "@/hooks/use-medipulse";

const descriptions: Record<AppView, string> = {
  overview: "Here’s what’s happening across your healthcare network today.",
  inventory: "Track on-hand stock, monitor expiry dates, and manage replenishment.",
  alerts: "Clear, actionable early warnings based on your current inventory.",
  redistribution: "Safely rebalance medicines across your healthcare network.",
  forecast: "Understand demand patterns and plan ahead with transparent estimates.",
  expiry: "Find batches at risk and reduce medicine wastage.",
  procurement: "Plan order dates and quantities around demand and supplier lead time.",
  assistant: "Ask questions about stock, expiry, procurement, and proposed transfers.",
};

export default function WorkspacePageHeading({
  view,
  centersCount,
  today,
  storageError,
  toast,
  onAddMedicine,
  onDismissStorageError,
}: {
  view: AppView;
  centersCount: number;
  today: Date;
  storageError: string;
  toast: string;
  onAddMedicine: () => void;
  onDismissStorageError: () => void;
}) {
  const navigationItem = navigation.find((entry) => entry.id === view)!;
  const greeting =
    today.getHours() < 12
      ? "Good morning"
      : today.getHours() < 18
        ? "Good afternoon"
        : "Good evening";

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-kicker">
            <span className="live-dot" /> LIVE INVENTORY SNAPSHOT
            <span className="kicker-divider">·</span> {centersCount} CENTRES
          </div>
          <h1>
            {view === "overview" ? `${greeting}, Alex` : navigationItem.label}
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
            <button className="button button-primary" onClick={onAddMedicine}>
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
              onClick={onDismissStorageError}
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}
    </>
  );
}
