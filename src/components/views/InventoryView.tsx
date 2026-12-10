"use client";

import { memo } from "react";
import { ChevronDown, Filter, MapPin, Search } from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { RISK_ORDER } from "@/lib/constants";
import type { RiskLevel } from "@/lib/types";
import InventoryTable from "@/components/views/InventoryTable";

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
      <InventoryTable
        items={filteredInventory}
        inventoryCount={data.inventory.length}
        safetyDays={data.safetyDays}
        assessments={assessments}
        onEdit={openForm}
        onDelete={deleteItem}
      />
    </section>
  );
}

export default memo(InventoryView);
