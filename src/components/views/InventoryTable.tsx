"use client";

import { MapPin, Pill, Search, Settings2, X } from "lucide-react";
import { formatDailyUse, formatDate, formatStockCover } from "@/lib/format";
import { getAverageDailyConsumption } from "@/lib/consumption";
import type { StockoutAssessment } from "@/lib/stockout";
import type { InventoryItem } from "@/lib/types";
import EmptyState from "@/components/EmptyState";
import StatusBadge from "@/components/StatusBadge";

function stockPercent(stock: number, minimum: number): number {
  return Math.min(100, Math.round((stock / Math.max(minimum * 2, 1)) * 100));
}

export default function InventoryTable({
  items,
  inventoryCount,
  safetyDays,
  assessments,
  onEdit,
  onDelete,
}: {
  items: InventoryItem[];
  inventoryCount: number;
  safetyDays: number;
  assessments: Map<string, StockoutAssessment>;
  onEdit: (item: InventoryItem) => void;
  onDelete: (item: InventoryItem) => void;
}) {
  return (
    <>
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
            {items.map((item) => {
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
                      className={assessment.daysRemaining <= safetyDays ? "cover-warning" : ""}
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
                        onClick={() => onEdit(item)}
                      >
                        <Settings2 size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Delete ${item.name}`}
                        onClick={() => onDelete(item)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!items.length && (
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
          Showing <strong>{items.length}</strong> of <strong>{inventoryCount}</strong> inventory
          records
        </span>
        <span>
          <span className="footer-dot" /> Saved in this browser
        </span>
      </div>
    </>
  );
}
