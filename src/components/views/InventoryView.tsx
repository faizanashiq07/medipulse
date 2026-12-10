"use client";

import { memo } from "react";
import { ChevronDown, Filter, MapPin, Pill, Search, Settings2, X } from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatDailyUse, formatDate, formatStockCover } from "@/lib/format";
import { getAverageDailyConsumption } from "@/lib/stockout";
import { RISK_ORDER } from "@/lib/constants";
import type { RiskLevel } from "@/lib/types";
import EmptyState from "@/components/EmptyState";
import StatusBadge from "@/components/StatusBadge";

function stockPercent(stock: number, minimum: number): number {
  return Math.min(100, Math.round((stock / Math.max(minimum * 2, 1)) * 100));
}

function InventoryView() {
  const {
    data,
    centers,
    assessments,
    search,
    setSearch,
    inventoryFilter,
    setInventoryFilter,
    centerFilter,
    setCenterFilter,
    sortBy,
    setSortBy,
    filteredInventory,
    openForm,
    deleteItem,
  } = useMedipulse();
  return (
    <section className="surface-card table-card">
      <div className="table-toolbar">
        <div className="filter-group">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Search inventory"
              placeholder="Search medicines, batches…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <kbd>⌘ K</kbd>
          </label>
          <label className="filter-select">
            <Filter size={15} />
            <select
              aria-label="Filter by risk"
              value={inventoryFilter}
              onChange={(event) => setInventoryFilter(event.target.value)}
            >
              <option value="all">All stock levels</option>
              {RISK_ORDER.map((risk: RiskLevel) => (
                <option value={risk} key={risk}>
                  {risk} risk
                </option>
              ))}
            </select>
          </label>
          <label className="filter-select center-select">
            <MapPin size={15} />
            <select
              aria-label="Filter by healthcare centre"
              value={centerFilter}
              onChange={(event) => setCenterFilter(event.target.value)}
            >
              <option value="all">All centres</option>
              {centers.map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="sort-select">
          Sort by
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="risk">Risk level</option>
            <option value="name">Name</option>
            <option value="stock">Lowest stock</option>
            <option value="expiry">Expiry date</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      <div className="table-scroll">
        <table className="inventory-table">
          <caption className="sr-only">Medicine inventory records</caption>
          <thead>
            <tr>
              {[
                "Medicine",
                "Centre",
                "Stock level",
                "Daily use",
                "Est. cover",
                "Expiry",
                "Risk",
                "Actions",
              ].map((heading) => (
                <th scope="col" key={heading}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredInventory.map((item) => {
              const assessment = assessments.get(item.id)!;
              return (
                <tr key={item.id}>
                  <td>
                    <div className="medicine-cell">
                      <span
                        className={`medicine-symbol ${assessment.risk === "critical" || assessment.risk === "high" ? "medicine-symbol-risk" : ""}`}
                      >
                        <Pill size={16} />
                      </span>
                      <span>
                        <strong>{item.name}</strong>
                        <small>
                          {item.strength} · Batch {item.batch}
                        </small>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="table-center">{item.centerName}</span>
                  </td>
                  <td>
                    <div className="stock-cell">
                      <div className="stock-meter">
                        <span
                          className={`stock-fill fill-${assessment.risk}`}
                          style={{ width: `${stockPercent(item.currentStock, item.minStock)}%` }}
                        />
                      </div>
                      <span className="stock-number">
                        {item.currentStock}
                        <small> / {item.minStock} min</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    {formatDailyUse(getAverageDailyConsumption(item))}
                    <span className="muted-suffix"> / day</span>
                  </td>
                  <td>
                    <strong
                      className={assessment.daysRemaining <= data.safetyDays ? "cover-warning" : ""}
                    >
                      {formatStockCover(assessment.daysRemaining)}
                    </strong>
                  </td>
                  <td>{formatDate(item.expiryDate)}</td>
                  <td>
                    <StatusBadge risk={assessment.risk} />
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="icon-button"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => openForm(item)}
                      >
                        <Settings2 size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Delete ${item.name}`}
                        onClick={() => deleteItem(item)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!filteredInventory.length && (
              <tr>
                <td colSpan={8}>
                  <EmptyState
                    icon={Search}
                    title="No medicines found"
                    detail="Try changing your search or filters."
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>
          Showing <strong>{filteredInventory.length}</strong> of{" "}
          <strong>{data.inventory.length}</strong> inventory records
        </span>
        <span>
          <span className="footer-dot" /> Saved in this browser
        </span>
      </div>
    </section>
  );
}

export default memo(InventoryView);
