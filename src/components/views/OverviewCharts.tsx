"use client";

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
import { ChevronDown, MoreHorizontal } from "lucide-react";

type Props = {
  chartHistory: Array<{ week: string; consumption: number }>;
  inventoryBars: Array<{ name: string; count: number; fill: string }>;
  consumptionChange: number | null;
  onShowForecast: () => void;
  onShowInventory: () => void;
};

export default function OverviewCharts({
  chartHistory,
  inventoryBars,
  consumptionChange,
  onShowForecast,
  onShowInventory,
}: Props) {
  return (
    <section className="chart-grid">
      <article className="surface-card chart-card">
        <div className="card-title-row">
          <div>
            <h3>Consumption overview</h3>
            <p>Weekly units dispensed across all centres</p>
          </div>
          <button className="select-button" onClick={onShowForecast}>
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
            onClick={onShowInventory}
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
  );
}
