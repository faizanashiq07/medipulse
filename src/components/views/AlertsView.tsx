"use client";

import { memo } from "react";
import { AlertTriangle, CircleAlert, Clock3, ShieldCheck } from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";
import EmptyState from "@/components/EmptyState";
import AlertDetail from "@/components/views/AlertDetail";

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
        {filteredAlerts.map((row) => (
          <AlertDetail
            key={row.item.id}
            row={row}
            recommendations={recommendations}
            updateAlert={updateAlert}
          />
        ))}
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
