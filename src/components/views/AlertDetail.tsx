"use client";

import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Lightbulb,
  MapPin,
  Package,
  Truck,
} from "lucide-react";
import type { WarningRow } from "@/hooks/use-medipulse";
import { formatDate } from "@/lib/format";
import { explainRisk } from "@/lib/insights";
import type { RedistributionRecommendation } from "@/lib/stockout";
import type { AlertStatus } from "@/lib/types";
import StatusBadge from "@/components/StatusBadge";

export default function AlertDetail({
  row,
  recommendations,
  updateAlert,
}: {
  row: WarningRow;
  recommendations: RedistributionRecommendation[];
  updateAlert: (itemId: string, status: AlertStatus) => void;
}) {
  const { item, assessment, record } = row;
  const insight = explainRisk(item, assessment, recommendations);

  return (
    <article className={`alert-detail-row alert-${assessment.risk}`}>
      <span className={`warning-icon risk-icon-${assessment.risk}`}>
        <AlertTriangle size={18} />
      </span>
      <div className="alert-detail-main">
        <div className="alert-detail-title">
          <strong>{item.name}</strong>
          <StatusBadge risk={assessment.risk} />
          {assessment.confirmedShortage ? (
            <span className="confirmed-label">Confirmed stockout</span>
          ) : (
            <span className="estimate-label">Estimate</span>
          )}
        </div>
        <p>{assessment.reason}</p>
        <p>
          <strong>Cause:</strong> {insight.cause}
        </p>
        <p>
          <strong>Affected facilities:</strong> {insight.affectedFacilities.join(", ")}
        </p>
        <div className="alert-meta">
          <span>
            <MapPin size={13} />
            {item.centerName}
          </span>
          <span>
            <Package size={13} />
            {item.currentStock} units on hand
          </span>
          <span>
            <Truck size={13} />
            {item.expectedDeliveryDate
              ? `${item.incomingQuantity} incoming · ${assessment.deliveryOverdue ? "Overdue" : formatDate(item.expectedDeliveryDate)}`
              : "No delivery scheduled"}
          </span>
          <span>
            <CalendarDays size={13} />
            Stockout estimate:{" "}
            {assessment.estimatedStockoutDate
              ? formatDate(assessment.estimatedStockoutDate)
              : "Unavailable"}
          </span>
        </div>
        <div className="alert-recommendation">
          <Lightbulb size={15} />
          <span>
            <strong>{assessment.urgency}.</strong> Suggested replenishment:{" "}
            {assessment.recommendedQuantity} units. {insight.recommendedAction}
          </span>
        </div>
      </div>
      <div className="alert-actions">
        {record?.status === "resolved" ? (
          <span className="acknowledged-label">
            <CheckCircle2 size={14} /> Resolved
          </span>
        ) : (
          <>
            {record?.status === "acknowledged" ? (
              <span className="acknowledged-label">
                <Check size={14} /> Acknowledged
              </span>
            ) : (
              <button
                className="button button-quiet button-small"
                onClick={() => updateAlert(item.id, "acknowledged")}
              >
                Acknowledge
              </button>
            )}
            <button
              className="button button-primary button-small"
              onClick={() => updateAlert(item.id, "resolved")}
            >
              <CheckCircle2 size={14} />
              Resolve
            </button>
          </>
        )}
      </div>
    </article>
  );
}
