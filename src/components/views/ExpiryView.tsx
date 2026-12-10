"use client";

import { memo } from "react";
import { ShieldCheck } from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatDate } from "@/lib/format";
import EmptyState from "@/components/EmptyState";

function ExpiryView() {
  const { data, expiryAssessments } = useMedipulse();
  const expiring = data.inventory
    .map((item) => ({ item, assessment: expiryAssessments.get(item.id)! }))
    .filter(({ assessment }) => assessment.status !== "ok")
    .sort((a, b) => a.assessment.daysToExpiry - b.assessment.daysToExpiry);
  return (
    <section className="surface-card table-card">
      <div className="table-scroll">
        <table className="inventory-table">
          <caption className="sr-only">Medicine batches approaching expiry</caption>
          <thead>
            <tr>
              <th scope="col">Medicine</th>
              <th scope="col">Centre</th>
              <th scope="col">Expiry date</th>
              <th scope="col">At-risk units</th>
              <th scope="col">Recommended action</th>
            </tr>
          </thead>
          <tbody>
            {expiring.map(({ item, assessment }) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.name}</strong>
                  <small> · Batch {item.batch}</small>
                </td>
                <td>{item.centerName}</td>
                <td>
                  {assessment.status === "expired"
                    ? "Expired"
                    : `${assessment.daysToExpiry} days · ${formatDate(item.expiryDate)}`}
                </td>
                <td>{assessment.atRiskUnits}</td>
                <td>{assessment.recommendedAction}</td>
              </tr>
            ))}
            {!expiring.length && (
              <tr>
                <td colSpan={5}>
                  <EmptyState
                    icon={ShieldCheck}
                    title="No expiry risks"
                    detail="No batches are expired or inside the warning window."
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default memo(ExpiryView);
