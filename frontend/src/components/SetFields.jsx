// ช่องกรอก 1 set: น้ำหนัก, reps, RPE, RIR, พัก (คนที่ 3 — ใช้ใน Logger และแก้ set ในประวัติ)
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

const FIELDS = [
  { key: "actual_weight", label: "น้ำหนัก", unit: "kg", inputMode: "decimal", wide: true },
  { key: "actual_reps", label: "Reps", inputMode: "numeric", wide: true, required: true },
  { key: "rpe", label: "RPE", unit: "1–10", inputMode: "decimal" },
  { key: "rir", label: "RIR", unit: "0–5", inputMode: "numeric" },
  { key: "actual_rest_seconds", label: "พัก", unit: "วินาที", inputMode: "numeric" },
];

export default function SetFields({ idPrefix, values, onChange, placeholders = {}, disabled = false, invalid = false }) {
  return (
    <div className="grid grid-cols-6 gap-2">
      {FIELDS.map((field) => {
        const id = `${idPrefix}-${field.key}`;
        return (
          <div key={field.key} className={field.wide ? "col-span-3" : "col-span-2"}>
            <label htmlFor={id} className="mb-1 block text-xs text-muted">
              {field.label}
              {field.unit && <span className="text-subtle"> ({field.unit})</span>}
              {field.required && <span className="text-brand"> *</span>}
            </label>
            <input
              id={id}
              type="text"
              inputMode={field.inputMode}
              autoComplete="off"
              value={values[field.key]}
              placeholder={placeholders[field.key] ?? ""}
              disabled={disabled}
              aria-invalid={invalid || undefined}
              onChange={(e) => onChange({ ...values, [field.key]: e.target.value })}
              className={`min-h-11 w-full rounded-sm border bg-ink px-3 py-1.5 text-center placeholder:text-subtle disabled:opacity-60 ${FOCUS_RING} ${
                field.wide ? "font-display text-2xl" : "text-base"
              } ${invalid ? "border-danger" : "border-line-strong"}`}
            />
          </div>
        );
      })}
    </div>
  );
}
