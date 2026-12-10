"use client";

import { Bell, ChevronRight, Menu } from "lucide-react";
import { memo } from "react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatDate } from "@/lib/format";
import { navigation } from "@/components/navigation";

function Topbar() {
  const { view, setView, today, activeAlerts, setMobileSidebarOpen } = useMedipulse();
  const currentNav = navigation.find((entry) => entry.id === view)!;
  return (
    <header className="topbar">
      <button
        className="mobile-menu icon-button"
        aria-label="Open navigation"
        onClick={() => setMobileSidebarOpen(true)}
      >
        <Menu size={20} />
      </button>
      <div className="breadcrumb">
        <span>Community Health</span>
        <ChevronRight size={14} />
        <strong>{currentNav.label}</strong>
      </div>
      <div className="topbar-right">
        <span className="current-day">{formatDate(today)}</span>
        <button
          className="icon-button notification-button"
          aria-label={`${activeAlerts.length} active alerts`}
          onClick={() => setView("alerts")}
        >
          <Bell size={18} />
          {activeAlerts.length > 0 && <i />}
        </button>
        <span className="top-profile">AM</span>
      </div>
    </header>
  );
}

export default memo(Topbar);
