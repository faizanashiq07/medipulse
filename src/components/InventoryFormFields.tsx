"use client";

export type MedicineFormValues = {
  name: string;
  category: string;
  strength: string;
  batch: string;
  expiryDate: string;
  centerId: string;
  currentStock: string;
  minStock: string;
  safetyStock: string;
  avgDailyConsumption: string;
  supplier: string;
  supplierLeadTimeDays: string;
  expectedDeliveryDate: string;
  incomingQuantity: string;
};

export default function InventoryFormFields({
  form,
  centers,
  update,
}: {
  form: MedicineFormValues;
  centers: Array<[string, string]>;
  update: (key: keyof MedicineFormValues, value: string) => void;
}) {
  const field = (key: keyof MedicineFormValues, label: string, type = "text", required = true) => (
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
    <div className="form-grid">
      {field("name", "Medicine name")}
      <label className="field">
        <span>Category *</span>
        <select value={form.category} onChange={(event) => update("category", event.target.value)}>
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
        <select value={form.centerId} onChange={(event) => update("centerId", event.target.value)}>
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
  );
}
