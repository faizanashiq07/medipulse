"use client";

import { memo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  MapPin,
  Pill,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatStockCover } from "@/lib/format";
import EmptyState from "@/components/EmptyState";
import StatCard from "@/components/StatCard";
import StatusBadge from "@/components/StatusBadge";
import OverviewCharts from "@/components/views/OverviewCharts";

function OverviewView() {
  const {
    data,
    centers,
    criticalCount,
    riskCount,
    uniqueMedicineCount,
    activeAlerts,
    chartHistory,
    consumptionChange,
    inventoryBars,
    assessments,
    setView,
    setSearch,
  } = useMedipulse();
  return (
    <>
      <section className="stats-grid">
        <StatCard
          label="Medicine types"
          value={uniqueMedicineCount}
          detail={`${data.inventory.length} centre-level records`}
          icon={Pill}
          tone="blue"
        />
        <StatCard
          label="Healthcare centres"
          value={centers.length}
          detail="Connected in this workspace"
          icon={MapPin}
          tone="violet"
        />
        <StatCard
          label="Critical stock alerts"
          value={criticalCount}
          detail={criticalCount ? "Needs immediate attention" : "No critical items"}
          icon={CircleAlert}
          tone="red"
        />
        <StatCard
          label="Medicines at risk"
          value={riskCount}
          detail={`${activeAlerts.length} active warnings`}
          icon={TrendingDown}
          tone="amber"
        />
      </section>
      <OverviewCharts
        chartHistory={chartHistory}
        inventoryBars={inventoryBars}
        consumptionChange={consumptionChange}
        onShowForecast={() => setView("forecast")}
        onShowInventory={() => setView("inventory")}
      />
      <section className="lower-grid">
        <article className="surface-card alert-card">
          <div className="card-title-row">
            <div>
              <h3>Recent stock warnings</h3>
              <p>Items that may need action soon</p>
            </div>
            <button className="text-button" onClick={() => setView("alerts")}>
              View all <ArrowRight size={14} />
            </button>
          </div>
          {activeAlerts.slice(0, 4).map(({ item, assessment }) => (
            <button
              className="warning-row"
              key={item.id}
              onClick={() => {
                setView("inventory");
                setSearch(item.name);
              }}
            >
              <span className={`warning-icon risk-icon-${assessment.risk}`}>
                <AlertTriangle size={17} />
              </span>
              <span className="warning-main">
                <strong>{item.name}</strong>
                <small>
                  {item.centerName} · {formatStockCover(assessment.daysRemaining)} left
                </small>
              </span>
              <StatusBadge risk={assessment.risk} />
              <ChevronRight className="row-chevron" size={16} />
            </button>
          ))}
          {!activeAlerts.length && (
            <EmptyState
              icon={ShieldCheck}
              title="All clear"
              detail="No items currently need attention."
            />
          )}
        </article>
        <article className="surface-card action-card">
          <div className="card-title-row">
            <div>
              <h3>Recommended actions</h3>
              <p>Priority steps from your live inventory</p>
            </div>
            <span className="action-count">{Math.min(activeAlerts.length, 3)} actions</span>
          </div>
          {activeAlerts.slice(0, 3).map(({ item, assessment }, index) => (
            <div className="action-row" key={item.id}>
              <span
                className={`action-number ${assessment.risk === "critical" ? "action-number-red" : ""}`}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="action-copy">
                <strong>{assessment.urgency}</strong>
                <span>
                  {item.name} · order {assessment.recommendedQuantity} units
                </span>
              </div>
              <button
                className="icon-button action-go"
                aria-label={`View ${item.name} alert`}
                onClick={() => setView("alerts")}
              >
                <ArrowUpRight size={16} />
              </button>
            </div>
          ))}
          {!activeAlerts.length && (
            <EmptyState
              icon={CheckCheck}
              title="No actions needed"
              detail="We’ll surface practical next steps here."
            />
          )}
          <button className="assistant-prompt" onClick={() => setView("assistant")}>
            <span className="prompt-spark">
              <Sparkles size={16} />
            </span>
            <span>
              <strong>Need a quick answer?</strong>
              <small>Ask Pulse about your stock levels</small>
            </span>
            <ArrowRight size={16} />
          </button>
        </article>
      </section>
      <span className="sr-only">
        {data.inventory.filter((item) => assessments.has(item.id)).length} assessments calculated
      </span>
    </>
  );
}

export default memo(OverviewView);
