"use client";

import {
  ArrowRight,
  ChevronDown,
  HeartPulse,
  Lightbulb,
  MoreHorizontal,
  Settings2,
  X,
} from "lucide-react";
import { memo } from "react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { navigation } from "@/components/navigation";

function Sidebar() {
  const {
    view,
    setView,
    centers,
    data,
    centerFilter,
    setCenterFilter,
    activeAlerts,
    mobileSidebarOpen,
    setMobileSidebarOpen,
  } = useMedipulse();
  return (
    <>
      <aside className={`sidebar ${mobileSidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <span className="brand-mark">
            <HeartPulse size={22} strokeWidth={2.2} />
          </span>
          <span>
            Medi<span>Pulse</span>
          </span>
          <button
            className="mobile-close icon-button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={19} />
          </button>
        </div>
        <div className="workspace-picker">
          <div className="workspace-logo">CH</div>
          <span>
            <strong>Community Health</strong>
            <small>Regional network</small>
          </span>
          <ChevronDown size={15} />
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              aria-current={view === id ? "page" : undefined}
              className={`nav-item ${view === id ? "nav-active" : ""}`}
              onClick={() => {
                setView(id);
                setMobileSidebarOpen(false);
              }}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === "alerts" && activeAlerts.length > 0 && (
                <span className="nav-count">{activeAlerts.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="side-label side-centres-label">HEALTHCARE CENTRES</div>
        <div className="centre-list">
          {centers.map(([id, name], index) => (
            <button
              key={id}
              className={`centre-item ${centerFilter === id ? "centre-selected" : ""}`}
              onClick={() => {
                setCenterFilter(centerFilter === id ? "all" : id);
                setView("inventory");
              }}
            >
              <span className={`centre-dot centre-dot-${index % 4}`} />
              {name}
              <span className="centre-stock-count">
                {data.inventory.filter((item) => item.centerId === id).length}
              </span>
            </button>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="support-card">
            <span className="support-icon">
              <Lightbulb size={17} />
            </span>
            <strong>Stockout prevention</strong>
            <p>Plan ahead with demand insights and shared inventory.</p>
            <button onClick={() => setView("forecast")}>
              Explore forecasts <ArrowRight size={13} />
            </button>
          </div>
          <button className="sidebar-settings" onClick={() => setView("forecast")}>
            <Settings2 size={17} />
            Forecast settings
          </button>
          <div className="sidebar-profile">
            <span className="profile-avatar">AM</span>
            <span>
              <strong>Alex Morgan</strong>
              <small>Inventory manager</small>
            </span>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>
      {mobileSidebarOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}
    </>
  );
}

export default memo(Sidebar);
