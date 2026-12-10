"use client";

import { memo } from "react";
import { useMedipulse } from "@/hooks/use-medipulse";
import { formatDate } from "@/lib/format";
import { planProcurement } from "@/lib/procurement";

function ProcurementView() {
  const { data, today } = useMedipulse();
  const plans = data.inventory
    .map((item) => ({ item, plan: planProcurement(item, data.safetyDays, today) }))
    .sort((a, b) => a.plan.reorderByDate.localeCompare(b.plan.reorderByDate));
  return (
    <section className="surface-card table-card">
      <div className="table-scroll">
        <table className="inventory-table">
          <caption className="sr-only">Lead-time-aware procurement plan</caption>
          <thead>
            <tr>
              <th scope="col">Medicine</th>
              <th scope="col">Centre</th>
              <th scope="col">Reorder by</th>
              <th scope="col">Order quantity</th>
              <th scope="col">Lead time</th>
              <th scope="col">Urgency</th>
            </tr>
          </thead>
          <tbody>
            {plans.map(({ item, plan }) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.name}</strong>
                  <small> · {item.batch}</small>
                </td>
                <td>{item.centerName}</td>
                <td>{formatDate(plan.reorderByDate)}</td>
                <td>{plan.orderQuantity} units</td>
                <td>{plan.leadTimeDays} days</td>
                <td>{plan.urgency}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default memo(ProcurementView);
