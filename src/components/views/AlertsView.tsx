"use client";

import { memo } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Lightbulb,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatDate } from "@/lib/format";
import { explainRisk } from "@/lib/insights";
import EmptyState from "@/components/EmptyState";
import StatusBadge from "@/components/StatusBadge";

function AlertsView() {
  const {
    activeAlerts,
    recommendations,
    filteredAlerts,
    alertFilter,
    setAlertFilter,
    alertSeverityFilter,
    setAlertSeverityFilter,
    updateAlert,
  } = useMedipulse();
  return (
    <>
      <section className="alert-summary-grid">
        <div className="alert-summary">
          <span className="summary-icon summary-red">
            <CircleAlert size={18} />
          </span>
          <div>
            <small>Critical</small>
            <strong>
              {activeAlerts.filter(({ assessment }) => assessment.risk === "critical").length}
            </strong>
          </div>
        </div>
        <div className="alert-summary">
          <span className="summary-icon summary-orange">
            <AlertTriangle size={18} />
          </span>
          <div>
            <small>High risk</small>
            <strong>
              {activeAlerts.filter(({ assessment }) => assessment.risk === "high").length}
            </strong>
          </div>
        </div>
        <div className="alert-summary">
          <span className="summary-icon summary-yellow">
            <Clock3 size={18} />
          </span>
          <div>
            <small>Needs review</small>
            <strong>
              {activeAlerts.filter(({ assessment }) => assessment.risk === "medium").length}
            </strong>
          </div>
        </div>
      </section>
      <section className="surface-card alert-list-card">
        <div className="card-title-row alert-list-heading">
          <div>
            <h3>Stock warning inbox</h3>
            <p>Estimates use recent consumption, safety stock, and scheduled deliveries.</p>
          </div>
          <div className="alert-filters">
            <label className="filter-select">
              <select
                aria-label="Filter by severity"
                value={alertSeverityFilter}
                onChange={(event) => setAlertSeverityFilter(event.target.value)}
              >
                <option value="all">All severities</option>
                <option value="critical">Critical</option>
                <option value="high">High risk</option>
                <option value="medium">Medium risk</option>
              </select>
            </label>
            <label className="filter-select">
              <select
                aria-label="Filter alerts by status"
                value={alertFilter}
                onChange={(event) => setAlertFilter(event.target.value)}
              >
                <option value="active">Active alerts</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
              </select>
            </label>
          </div>
        </div>
        {filteredAlerts.map(({ item, assessment, record }) => {
          const insight = explainRisk(item, assessment, recommendations);
          return (
            <article className={`alert-detail-row alert-${assessment.risk}`} key={item.id}>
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
              <p><strong>Cause:</strong> {insight.cause}</p>
              <p><strong>Affected facilities:</strong> {insight.affectedFacilities.join(", ")}</p>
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
                  {assessment.recommendedQuantity} units.
                  {" "}{insight.recommendedAction}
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
        })}
        {!filteredAlerts.length && (
          <EmptyState
            icon={ShieldCheck}
            title="Nothing in this view"
            detail="There are no alerts matching this status filter."
          />
        )}
        <div className="estimate-note">
          <CircleAlert size={14} />
          <span>Risk and stockout dates are estimates unless recorded stock is zero.</span>
        </div>
      </section>
    </>
  );
}

export default memo(AlertsView);
