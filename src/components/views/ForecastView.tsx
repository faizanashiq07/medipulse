"use client";

import { memo } from "react";
import { Activity, Boxes, ChevronDown, Lightbulb, Pill, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatDate, formatDailyUse, formatStockCover } from "@/lib/format";
import { getAverageDailyConsumption } from "@/lib/stockout";
import EmptyState from "@/components/EmptyState";
import StatCard from "@/components/StatCard";

function ForecastView() {
  const {
    data,
    setData,
    assessments,
    selectedForecast,
    forecastItemId,
    setForecastItemId,
    forecastData,
    forecastWeekly,
  } = useMedipulse();
  return (
    <>
      <section className="forecast-controls surface-card">
        <div className="forecast-select-wrap">
          <span className="eyebrow">Forecasting for</span>
          <label className="forecast-select">
            <Pill size={17} />
            <select
              aria-label="Select medicine to forecast"
              value={forecastItemId}
              onChange={(event) => setForecastItemId(event.target.value)}
            >
              {data.inventory.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.centerName}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
        </div>
        <div className="forecast-adjustments">
          <div className="seasonal-control">
            <label htmlFor="seasonality">
              Seasonal demand adjustment{" "}
              <strong>
                {data.seasonalAdjustment > 0 ? "+" : ""}
                {data.seasonalAdjustment}%
              </strong>
            </label>
            <div className="range-wrap">
              <span>−25%</span>
              <input
                id="seasonality"
                type="range"
                min="-25"
                max="35"
                step="1"
                value={data.seasonalAdjustment}
                onChange={(event) =>
                  setData((previous) => ({
                    ...previous,
                    seasonalAdjustment: Number(event.target.value),
                  }))
                }

              />
              <span>+35%</span>
            </div>
          </div>
          <div className="seasonal-control">
            <label htmlFor="safety-days">
              Safety stock cover <strong>{data.safetyDays} days</strong>
            </label>
            <div className="range-wrap">
              <span>3 days</span>
              <input
                id="safety-days"
                type="range"
                min="3"
                max="30"
                step="1"
                value={data.safetyDays}
                onChange={(event) =>
                  setData((previous) => ({ ...previous, safetyDays: Number(event.target.value) }))
                }
              />
              <span>30 days</span>
            </div>
          </div>
        </div>
      </section>
      {selectedForecast ? (
        <>
          <section className="forecast-metric-grid">
            <StatCard
              label="Average daily use"
              value={`${formatDailyUse(getAverageDailyConsumption(selectedForecast))} units`}
              detail={`at ${selectedForecast.centerName}`}
              icon={Activity}
              tone="blue"
            />
            <StatCard
              label="Expected weekly demand"
              value={`${forecastWeekly} units`}
              detail={`with ${data.seasonalAdjustment}% seasonal adjustment`}
              icon={TrendingUp}
              tone="violet"
            />
            <StatCard
              label="Current stock cover"
              value={formatStockCover(assessments.get(selectedForecast.id)?.daysRemaining ?? 0)}
              detail={`Next delivery ${selectedForecast.expectedDeliveryDate ? formatDate(selectedForecast.expectedDeliveryDate) : "not scheduled"}`}
              icon={Boxes}
              tone="amber"
            />
          </section>
          <section className="surface-card forecast-chart-card">
            <div className="card-title-row">
              <div>
                <h3>Historical and projected demand</h3>
                <p>
                  {selectedForecast.name} · {selectedForecast.centerName} · weekly units
                </p>
              </div>
              <span className="forecast-legend">
                <i className="key-blue" /> Actual <i className="key-violet" /> Forecast
              </span>
            </div>
            <div className="forecast-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={forecastData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} stroke="#edf0f5" />
                  <XAxis dataKey="week" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Actual"
                    stroke="#4385dc"
                    strokeWidth={2.5}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name="Forecast"
                    stroke="#7b73da"
                    strokeWidth={2.5}
                    strokeDasharray="5 5"
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="forecast-assumption">
              <span className="assumption-icon">
                <Lightbulb size={16} />
              </span>
              <div>
                <strong>How this forecast works</strong>
                <p>
                  Uses eight weekly observations, current average daily usage, seasonal adjustment,
                  and a 1.5% weekly trend.
                </p>
              </div>
            </div>
          </section>
        </>
      ) : (
        <EmptyState
          icon={Activity}
          title="No inventory to forecast"
          detail="Add a medicine record to see demand projections."
        />
      )}
    </>
  );
}

export default memo(ForecastView);
