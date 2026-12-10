"use client";

import { memo } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Pill,
  ShieldCheck,
} from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatDate } from "@/lib/format";
import EmptyState from "@/components/EmptyState";

function RedistributionView() {
  const { recommendations, data, proposeTransfer, setPendingDecision } = useMedipulse();
  return (
    <>
      <section className="redistribution-intro">
        <div className="redistribution-icon">
          <ArrowLeftRight size={20} />
        </div>
        <div>
          <strong>Move stock where it can make the biggest difference.</strong>
          <p>
            Recommendations protect minimum stock and safety reserves while checking expiry and
            transit.
          </p>
        </div>
        <span className="reserve-chip">
          <ShieldCheck size={14} /> Reserves protected
        </span>
      </section>
      <section className="transfer-grid">
        {recommendations.map((recommendation) => (
          <article className="surface-card transfer-card" key={recommendation.id}>
            <div className="transfer-card-top">
              <div className="transfer-medicine-icon">
                <Pill size={17} />
              </div>
              <div className="transfer-title">
                <strong>{recommendation.itemName}</strong>
                <span>{recommendation.strength}</span>
              </div>
              <span className="transfer-units">
                {recommendation.quantity}
                <small> units</small>
              </span>
            </div>
            <div className="route-line">
              <div className="route-stop">
                <span className="route-dot donor" />
                <div>
                  <small>Donor centre</small>
                  <strong>{recommendation.from.centerName}</strong>
                </div>
              </div>
              <div className="route-arrow">
                <ArrowRight size={15} />
              </div>
              <div className="route-stop">
                <span className="route-dot receiver" />
                <div>
                  <small>Receiving centre</small>
                  <strong>{recommendation.to.centerName}</strong>
                </div>
              </div>
            </div>
            <div className="transfer-insight">
              <Lightbulb size={15} />
              <p>{recommendation.explanation}</p>
            </div>
            <div className="transfer-card-footer">
              <span>
                <ShieldCheck size={14} />
                {recommendation.distanceUnknown
                  ? `Distance unknown (assumed ${recommendation.distanceKm} km)`
                  : `${recommendation.distanceKm} km`}
                {" · "}
                {recommendation.transitDays} transit day(s) · {recommendation.expiryRiskUnitsSaved}{" "}
                expiry-risk units saved
                {" · "}
                {recommendation.tripsRequired} trip(s)
              </span>
              <p>{recommendation.feasibilityReason}</p>
              <button
                className="button button-primary button-small"
                onClick={() => proposeTransfer(recommendation)}
              >
                Propose transfer <ArrowRight size={14} />
              </button>
            </div>
          </article>
        ))}
        {!recommendations.length && (
          <div className="surface-card empty-transfer">
            <EmptyState
              icon={CheckCircle2}
              title="No safe transfers needed"
              detail="No current shortage has a matching feasible donor."
            />
          </div>
        )}
      </section>
      <section className="surface-card transfer-history-card">
        <div className="card-title-row">
          <div>
            <h3>Transfer proposals</h3>
            <p>Stock changes only after an authorised approval.</p>
          </div>
          <span className="action-count">{data.transfers.length} recorded</span>
        </div>
        {data.transfers.length ? (
          data.transfers.slice(0, 5).map((transfer) => (
            <div className="history-transfer-row" key={transfer.id}>
              <span className="history-transfer-icon">
                <ArrowLeftRight size={16} />
              </span>
              <span>
                <strong>
                  {transfer.quantity} × {transfer.itemName}
                </strong>
                <small>
                  {transfer.fromCenterName} → {transfer.toCenterName}
                </small>
                <small>
                  Status: {transfer.status}
                  {transfer.decidedBy ? ` · ${transfer.decidedBy}` : ""}
                </small>
                <small>
                  {transfer.distanceUnknown
                    ? `Distance unknown (assumed ${transfer.distanceKm ?? 25} km)`
                    : `${transfer.distanceKm ?? "Unknown"} km`}
                  {" · "}
                  {transfer.transitDays ?? "Unknown"} day transit · {transfer.tripsRequired ?? 1}{" "}
                  trip(s) · {transfer.expiryRiskUnitsSaved ?? 0} expiry-risk units saved
                </small>
              </span>
              {transfer.status === "proposed" ? (
                <div className="row-actions">
                  <button
                    className="button button-primary button-small"
                    onClick={() => setPendingDecision({ transfer, decision: "approved" })}
                  >
                    Approve
                  </button>
                  <button
                    className="button button-quiet button-small"
                    onClick={() => setPendingDecision({ transfer, decision: "rejected" })}
                  >
                    Reject
                  </button>
                </div>
              ) : (
                <time>{formatDate(transfer.decidedAt ?? transfer.createdAt)}</time>
              )}
            </div>
          ))
        ) : (
          <EmptyState
            icon={ArrowLeftRight}
            title="No transfers proposed yet"
            detail="Choose a recommendation above to draft a proposal."
          />
        )}
      </section>
    </>
  );
}

export default memo(RedistributionView);
