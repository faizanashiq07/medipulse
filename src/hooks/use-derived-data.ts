"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { assessExpiry } from "@/lib/expiry";
import {
  assessStockout,
  getAverageDailyConsumption,
  getRedistributionRecommendations,
} from "@/lib/stockout";
import { RISK_RANK, WEEKLY_TREND_RATE } from "@/lib/constants";
import { seedInventory } from "@/lib/seed";
import type { AppData } from "@/lib/types";
import type { AppView } from "./medipulse-types";

const WEEK_LABELS = [
  "8 wk ago",
  "7 wk ago",
  "6 wk ago",
  "5 wk ago",
  "4 wk ago",
  "3 wk ago",
  "2 wk ago",
  "Last wk",
];
const FALLBACK_DATE = new Date("2026-12-05T00:00:00.000Z");

export function useDerivedData(data: AppData) {
  const [view, setView] = useState<AppView>("overview");
  const [today, setToday] = useState(FALLBACK_DATE);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [inventoryFilter, setInventoryFilter] = useState("all");
  const [centerFilter, setCenterFilter] = useState("all");
  const [sortBy, setSortBy] = useState("risk");
  const [alertFilter, setAlertFilter] = useState("active");
  const [alertSeverityFilter, setAlertSeverityFilter] = useState("all");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [forecastItemId, setForecastItemId] = useState(seedInventory[0].id);

  const assessments = useMemo(
    () =>
      new Map(
        data.inventory.map((item) => [item.id, assessStockout(item, data.safetyDays, today)]),
      ),
    [data.inventory, data.safetyDays, today],
  );
  const expiryAssessments = useMemo(
    () => new Map(data.inventory.map((item) => [item.id, assessExpiry(item, today)])),
    [data.inventory, today],
  );
  const centers = useMemo(
    () =>
      Array.from(new Map(data.inventory.map((item) => [item.centerId, item.centerName])).entries()),
    [data.inventory],
  );
  const allWarnings = useMemo(() => {
    const recordsByItem = new Map(data.alerts.map((alert) => [alert.itemId, alert]));
    return data.inventory
      .map((item) => ({
        item,
        assessment: assessments.get(item.id)!,
        record: recordsByItem.get(item.id),
      }))
      .filter(({ assessment }) => assessment.risk !== "low")
      .sort((a, b) => RISK_RANK[a.assessment.risk] - RISK_RANK[b.assessment.risk]);
  }, [data.inventory, data.alerts, assessments]);
  const activeAlerts = useMemo(
    () => allWarnings.filter(({ record }) => record?.status !== "resolved"),
    [allWarnings],
  );
  const recommendations = useMemo(
    () =>
      getRedistributionRecommendations(
        data.inventory,
        data.safetyDays,
        today,
        assessments,
        expiryAssessments,
      ),
    [data.inventory, data.safetyDays, today, assessments, expiryAssessments],
  );
  const criticalCount = activeAlerts.filter(
    ({ assessment }) => assessment.risk === "critical",
  ).length;
  const riskCount = allWarnings.length;
  const uniqueMedicineCount = new Set(
    data.inventory.map((item) => `${item.genericName}|${item.strength}`),
  ).size;
  const chartHistory = WEEK_LABELS.map((week, index) => ({
    week,
    consumption: data.inventory.reduce(
      (sum, item) => sum + (item.history[index] ?? item.avgDailyConsumption * 7),
      0,
    ),
  }));
  const previous = chartHistory.slice(0, 4).reduce((sum, item) => sum + item.consumption, 0);
  const recent = chartHistory.slice(4).reduce((sum, item) => sum + item.consumption, 0);
  const consumptionChange = previous > 0 ? ((recent - previous) / previous) * 100 : null;
  const inventoryBars = [
    {
      name: "Healthy",
      count: data.inventory.filter((item) => assessments.get(item.id)?.risk === "low").length,
      fill: "#23a785",
    },
    {
      name: "Watch",
      count: data.inventory.filter((item) => assessments.get(item.id)?.risk === "medium").length,
      fill: "#e7a847",
    },
    {
      name: "At risk",
      count: data.inventory.filter((item) =>
        ["high", "critical"].includes(assessments.get(item.id)?.risk ?? ""),
      ).length,
      fill: "#d96369",
    },
  ];
  const filteredInventory = useMemo(
    () =>
      data.inventory
        .filter((item) => {
          const query = deferredSearch.trim().toLowerCase();
          const matchesQuery =
            !query ||
            [
              item.name,
              item.genericName,
              item.category,
              item.strength,
              item.batch,
              item.centerName,
            ].some((value) => value.toLowerCase().includes(query));
          return (
            matchesQuery &&
            (inventoryFilter === "all" || assessments.get(item.id)?.risk === inventoryFilter) &&
            (centerFilter === "all" || item.centerId === centerFilter)
          );
        })
        .sort((a, b) => {
          if (sortBy === "name") return a.name.localeCompare(b.name);
          if (sortBy === "stock") return a.currentStock - b.currentStock;
          if (sortBy === "expiry") return a.expiryDate.localeCompare(b.expiryDate);
          return RISK_RANK[assessments.get(a.id)!.risk] - RISK_RANK[assessments.get(b.id)!.risk];
        }),
    [data.inventory, deferredSearch, inventoryFilter, centerFilter, sortBy, assessments],
  );
  const filteredAlerts = allWarnings.filter(({ assessment, record }) => {
    const status = record?.status ?? "open";
    return (
      (alertFilter === "active" ? status !== "resolved" : status === alertFilter) &&
      (alertSeverityFilter === "all" || assessment.risk === alertSeverityFilter)
    );
  });
  const selectedForecast =
    data.inventory.find((item) => item.id === forecastItemId) ?? data.inventory[0];
  const forecastData = selectedForecast
    ? [
        ...selectedForecast.history.map((actual, index) => ({
          week: WEEK_LABELS[index],
          actual,
          forecast: undefined,
        })),
        ...[1, 2, 3, 4].map((week) => ({
          week: `+${week} wk`,
          actual: undefined,
          forecast: Math.round(
            getAverageDailyConsumption(selectedForecast) *
              7 *
              (1 + data.seasonalAdjustment / 100) *
              (1 + week * WEEKLY_TREND_RATE),
          ),
        })),
      ]
    : [];
  const forecastWeekly = selectedForecast
    ? Math.round(
        getAverageDailyConsumption(selectedForecast) * 7 * (1 + data.seasonalAdjustment / 100),
      )
    : 0;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setToday(new Date()));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return {
    view,
    setView,
    today,
    centers,
    assessments,
    expiryAssessments,
    allWarnings,
    activeAlerts,
    recommendations,
    criticalCount,
    riskCount,
    uniqueMedicineCount,
    chartHistory,
    inventoryBars,
    consumptionChange,
    search,
    setSearch,
    inventoryFilter,
    setInventoryFilter,
    centerFilter,
    setCenterFilter,
    sortBy,
    setSortBy,
    filteredInventory,
    alertFilter,
    setAlertFilter,
    alertSeverityFilter,
    setAlertSeverityFilter,
    filteredAlerts,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    forecastItemId,
    setForecastItemId,
    selectedForecast,
    forecastData,
    forecastWeekly,
  };
}
