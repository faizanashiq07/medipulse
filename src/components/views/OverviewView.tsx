"use client";

import { memo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  MapPin,
  MoreHorizontal,
  Pill,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatStockCover } from "@/lib/format";
import EmptyState from "@/components/EmptyState";
import StatCard from "@/components/StatCard";
import StatusBadge from "@/components/StatusBadge";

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
      <section className="chart-grid">
        <article className="surface-card chart-card">
          <div className="card-title-row">
            <div>
              <h3>Consumption overview</h3>
              <p>Weekly units dispensed across all centres</p>
            </div>
            <button className="select-button" onClick={() => setView("forecast")}>
              Last 8 weeks <ChevronDown size={14} />
            </button>
          </div>
          <div className="chart-key">
            <span>
              <i className="key-blue" />
              Total consumption
            </span>
            <span
              className={`chart-caption ${consumptionChange !== null && consumptionChange < 0 ? "chart-caption-negative" : ""}`}
            >
              {consumptionChange === null
                ? "No previous consumption baseline"
                : `${consumptionChange > 0 ? "+" : ""}${consumptionChange.toFixed(1)}% vs previous 4 weeks`}
            </span>
          </div>
          <div className="chart-area">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartHistory} margin={{ top: 10, right: 6, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="consumptionFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4385dc" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#4385dc" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#edf0f5" />
                <XAxis dataKey="week" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="consumption"
                  stroke="#4385dc"
                  strokeWidth={2.5}
                  fill="url(#consumptionFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="surface-card chart-card status-chart-card">
          <div className="card-title-row">
            <div>
              <h3>Inventory health</h3>
              <p>Current records by stockout risk</p>
            </div>
            <button
              className="icon-button subtle"
              aria-label="Inventory health details"
              onClick={() => setView("inventory")}
            >
              <MoreHorizontal size={19} />
            </button>
          </div>
          <div className="chart-area chart-area-short">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={inventoryBars}>
                <CartesianGrid vertical={false} stroke="#edf0f5" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Records" radius={[6, 6, 0, 0]}>
                  {inventoryBars.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="legend-row">
            <span>
              <i className="legend-dot green" />
              Healthy {inventoryBars[0].count}
            </span>
            <span>
              <i className="legend-dot amber" />
              Watch {inventoryBars[1].count}
            </span>
            <span>
              <i className="legend-dot red" />
              At risk {inventoryBars[2].count}
            </span>
          </div>
        </article>
      </section>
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
