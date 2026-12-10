"use client";

import { useState, type FormEvent } from "react";
import { Check, X } from "lucide-react";
import { getAverageDailyConsumption } from "@/lib/stockout";
import type { InventoryItem } from "@/lib/types";

type Props = {
  item: InventoryItem | null;
  inventory: InventoryItem[];
  onSave: (item: InventoryItem) => void;
  onClose: () => void;
};

function createId(): string {
  return `medicine-${crypto.randomUUID()}`;
}

export default function InventoryForm({ item, inventory, onSave, onClose }: Props) {
  const centers = Array.from(
    new Map(inventory.map((entry) => [entry.centerId, entry.centerName])).entries(),
  );
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: item?.name ?? "",
    category: item?.category ?? "Antibiotic",
    strength: item?.strength ?? "",
    batch: item?.batch ?? "",
    expiryDate: item?.expiryDate ?? "",
    centerId: item?.centerId ?? centers[0]?.[0] ?? "",
    currentStock: String(item?.currentStock ?? ""),
    minStock: String(item?.minStock ?? ""),
    safetyStock: String(item?.safetyStock ?? ""),
    avgDailyConsumption: String(item ? getAverageDailyConsumption(item) : ""),
    supplier: item?.supplier ?? "",
    supplierLeadTimeDays: String(item?.supplierLeadTimeDays ?? 7),
    expectedDeliveryDate: item?.expectedDeliveryDate ?? "",
    incomingQuantity: String(item?.incomingQuantity ?? "0"),
  });
  const update = (key: keyof typeof form, value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const required = [form.name, form.strength, form.batch, form.expiryDate, form.supplier];
    if (required.some((value) => !value.trim())) {
      setError("Complete all required fields before saving.");
      return;
    }
    const numberKeys = [
      "currentStock",
      "minStock",
      "safetyStock",
      "avgDailyConsumption",
      "incomingQuantity",
      "supplierLeadTimeDays",
    ] as const;
    if (numberKeys.some((key) => !Number.isFinite(Number(form[key])) || Number(form[key]) < 0)) {
      setError("Stock, consumption, lead time, and reserve values must be non-negative numbers.");
      return;
    }
    const wholeKeys = ["currentStock", "minStock", "safetyStock", "incomingQuantity"] as const;
    if (wholeKeys.some((key) => !Number.isInteger(Number(form[key])))) {
      setError("Stock and quantity values must be whole units.");
      return;
    }
    if (Number(form.avgDailyConsumption) <= 0) {
      setError("Average daily consumption must be greater than zero.");
      return;
    }
    const centerName = centers.find(([id]) => id === form.centerId)?.[1];
    if (!centerName) {
      setError("Choose a healthcare centre.");
      return;
    }
    const duplicate = inventory.some(
      (entry) =>
        entry.id !== item?.id &&
        entry.centerId === form.centerId &&
        entry.genericName.toLowerCase() === form.name.trim().toLowerCase() &&
        entry.strength.toLowerCase() === form.strength.trim().toLowerCase() &&
        entry.batch.toLowerCase() === form.batch.trim().toLowerCase(),
    );
    if (duplicate) {
      setError("This medicine, strength, and batch already exist at that centre.");
      return;
    }
    const history = item?.history.length
      ? [...item.history.slice(-7), Number(form.avgDailyConsumption) * 7]
      : [];
    const avgDailyConsumption = history.length
      ? history.reduce((total, units) => total + units, 0) / history.length / 7
      : Number(form.avgDailyConsumption);
    onSave({
      id: item?.id ?? createId(),
      name: form.name.trim(),
      genericName: form.name.trim().toLowerCase(),
      category: form.category,
      strength: form.strength.trim(),
      batch: form.batch.trim(),
      expiryDate: form.expiryDate,
      centerId: form.centerId,
      centerName,
      currentStock: Number(form.currentStock),
      minStock: Number(form.minStock),
      safetyStock: Number(form.safetyStock),
      avgDailyConsumption,
      supplier: form.supplier.trim(),
      supplierLeadTimeDays: Number(form.supplierLeadTimeDays),
      expectedDeliveryDate: form.expectedDeliveryDate || null,
      incomingQuantity: Number(form.incomingQuantity),
      history,
    });
  }

  const field = (key: keyof typeof form, label: string, type = "text", required = true) => (
    <label className="field">
      <span>
        {label}
        {required && <i> *</i>}
      </span>
      <input
        type={type}
        value={form[key]}
        onChange={(event) => update(key, event.target.value)}
        required={required}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "1" : undefined}
      />
    </label>
  );

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="medicine-form-title"
      >
        <div className="modal-heading">
          <div>
            <span className="eyebrow">Inventory management</span>
            <h2 id="medicine-form-title">{item ? "Edit medicine" : "Add medicine"}</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}>
            <X size={19} />
          </button>
        </div>
        <form className="medicine-form" onSubmit={submit}>
          <div className="form-grid">
            {field("name", "Medicine name")}
            <label className="field">
              <span>Category *</span>
              <select
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
              >
                {[
                  "Antibiotic",
                  "Analgesic",
                  "Diabetes care",
                  "Respiratory",
                  "Rehydration",
                  "Supplement",
                  "Other",
                ].map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </label>
            {field("strength", "Strength")}
            {field("batch", "Batch number")}
            {field("expiryDate", "Expiry date", "date")}
            <label className="field">
              <span>Healthcare centre *</span>
              <select
                value={form.centerId}
                onChange={(event) => update("centerId", event.target.value)}
              >
                {centers.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {field("currentStock", "Current stock", "number")}
            {field("minStock", "Minimum stock", "number")}
            {field("safetyStock", "Safety reserve", "number")}
            {field("avgDailyConsumption", "Avg. daily use", "number")}
            {field("supplier", "Supplier")}
            {field("supplierLeadTimeDays", "Supplier lead time (days)", "number")}
            {field("expectedDeliveryDate", "Expected delivery", "date", false)}
            {field("incomingQuantity", "Incoming quantity", "number", false)}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="button button-quiet" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button button-primary">
              <Check size={16} />
              Save medicine
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
