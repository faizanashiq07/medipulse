"use client";

import { useEffect, useRef } from "react";
import type { TransferDecision } from "@/hooks/use-medipulse";

export default function TransferProposalDialog({
  pending,
  onConfirm,
  onCancel,
}: {
  pending: TransferDecision | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!pending) return;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
      if (event.key === "Tab") {
        event.preventDefault();
        cancelRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending, onCancel]);
  if (!pending) return null;
  return (
    <div className="modal-backdrop">
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="transfer-confirm-title"
      >
        <div className="modal-heading">
          <h2 id="transfer-confirm-title">
            Confirm {pending.decision === "approved" ? "approval" : "rejection"}
          </h2>
        </div>
        <p>
          {pending.decision === "approved" ? "Approve" : "Reject"} {pending.transfer.quantity} units
          of {pending.transfer.itemName} from {pending.transfer.fromCenterName} to{" "}
          {pending.transfer.toCenterName}?
        </p>
        <div className="modal-actions">
          <button ref={cancelRef} className="button button-quiet" onClick={onCancel}>
            Cancel
          </button>
          <button className="button button-primary" onClick={onConfirm}>
            Confirm {pending.decision}
          </button>
        </div>
      </section>
    </div>
  );
}
