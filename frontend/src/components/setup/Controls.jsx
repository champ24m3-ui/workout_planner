// ชิ้นส่วนคำตอบของหน้าตั้งค่าทีละคำถาม
import { useEffect, useRef } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { FOCUS_RING } from "../../lib/ui";

// ตัวเลือกเดียว (การ์ดแนวตั้ง) — เลือกแล้วไปขั้นถัดไปเอง
export function ChoiceList({ options, value, onPick, name }) {
  return (
    <div role="radiogroup" aria-label={name} className="space-y-2">
      {options.map((opt) => {
        const selected = value === opt.value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={opt.disabled}
            onClick={() => onPick(opt.value)}
            className={`flex min-h-16 w-full items-center gap-4 rounded-sm border px-4 py-3 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING} ${
              selected ? "border-brand bg-brand/10" : "border-line bg-surface hover:border-line-strong hover:bg-surface-2"
            }`}
          >
            {Icon && <Icon className={`h-6 w-6 shrink-0 ${selected ? "text-brand" : "text-muted"}`} aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-lg font-medium">
                {opt.label}
                {opt.badge && (
                  <span className="rounded-sm bg-brand px-1.5 py-0.5 text-xs font-semibold text-on-brand">{opt.badge}</span>
                )}
              </span>
              {opt.hint && <span className="block text-sm text-muted">{opt.hint}</span>}
            </span>
            {selected && <Check className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

// แถบสัปดาห์ (จำนวนวัน) — ตัวเลขใหญ่ด้านบน, ช่องเติมสีตามจำนวนที่เลือก
export function NumberGrid({ values, value, onPick, unit, name }) {
  return (
    <div>
      <div className="mb-8 flex items-baseline gap-3" aria-hidden="true">
        <span className={`font-display text-8xl leading-none ${value ? "text-brand" : "text-line-strong"}`}>{value ?? "–"}</span>
        <span className="text-lg text-muted">{unit} / สัปดาห์</span>
      </div>
      <div role="radiogroup" aria-label={name} className="flex gap-1.5">
        {values.map((n) => {
          const selected = value === n;
          const filled = value !== undefined && value !== null && n <= value;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${n} ${unit}`}
              onClick={() => onPick(n)}
              className={`group flex flex-1 flex-col items-center gap-2 rounded-sm ${FOCUS_RING}`}
            >
              <span
                className={`h-14 w-full rounded-sm transition-colors duration-150 ${
                  filled ? "bg-brand" : "bg-surface-2 group-hover:bg-line-strong"
                }`}
              />
              <span className={`text-sm tabular-nums ${selected ? "font-semibold text-fg" : "text-muted"}`}>{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// เลือกหลายอัน (chip) จำกัดจำนวน
export function ChipGroup({ options, values, onChange, max, name }) {
  const full = max !== undefined && values.length >= max;
  return (
    <div role="group" aria-label={name} className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const selected = values.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={selected}
            disabled={!selected && full}
            onClick={() => onChange(selected ? values.filter((v) => v !== opt.value) : [...values, opt.value])}
            className={`inline-flex min-h-12 items-center gap-1.5 rounded-full border px-4 text-base transition-colors duration-150 disabled:opacity-40 ${FOCUS_RING} ${
              selected ? "border-brand bg-brand text-on-brand" : "border-line-strong bg-surface hover:bg-surface-2"
            }`}
          >
            {selected && <Check className="h-4 w-4" aria-hidden="true" />}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// ตัวเลขใหญ่ + แถบเลื่อน + ปุ่ม −/+ (ส่วนสูง, น้ำหนัก)
// ปุ่ม −/+ ส่งเป็นฟังก์ชันของค่าล่าสุด เพื่อให้กดรัว ๆ แล้วนับครบทุกครั้ง
export function Ruler({ value, onChange, min, max, step, unit, label }) {
  const clamp = (n) => Math.min(max, Math.max(min, Math.round(n / step) * step));
  const shown = Number.isInteger(step) ? value : value.toFixed(1);
  return (
    <div className="space-y-8">
      <p className="text-center" aria-live="polite">
        <span className="font-display text-8xl leading-none">{shown}</span>
        <span className="ml-2 text-2xl text-muted">{unit}</span>
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`ลด ${label}`}
          onClick={() => onChange((prev) => clamp(prev - step))}
          className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface hover:bg-surface-2 ${FOCUS_RING}`}
        >
          <Minus className="h-5 w-5" aria-hidden="true" />
        </button>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          aria-valuetext={`${shown} ${unit}`}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
          className={`h-12 w-full cursor-pointer accent-brand ${FOCUS_RING}`}
        />
        <button
          type="button"
          aria-label={`เพิ่ม ${label}`}
          onClick={() => onChange((prev) => clamp(prev + step))}
          className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface hover:bg-surface-2 ${FOCUS_RING}`}
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex justify-between px-14 text-xs text-subtle" aria-hidden="true">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

// รายการปีเลื่อนแนวตั้ง ปีที่เลือกอยู่กลาง (แสดง พ.ศ. คู่ ค.ศ.)
export function YearPicker({ value, onChange, from, to }) {
  const listRef = useRef(null);
  const years = [];
  for (let y = to; y >= from; y -= 1) years.push(y);

  useEffect(() => {
    const el = listRef.current?.querySelector('[aria-checked="true"]');
    el?.scrollIntoView({ block: "center" });
  }, [value]);

  return (
    <div
      ref={listRef}
      role="radiogroup"
      aria-label="ปีเกิด"
      className="h-72 snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-sm border border-line bg-surface py-28 [scrollbar-width:none]"
    >
      {years.map((y) => {
        const selected = y === value;
        return (
          <button
            key={y}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(y)}
            className={`flex h-14 w-full snap-center items-center justify-center gap-3 transition-colors duration-150 ${FOCUS_RING} ${
              selected ? "bg-surface-2 text-fg" : "text-subtle hover:text-muted"
            }`}
          >
            <span className={`font-display leading-none ${selected ? "text-4xl" : "text-2xl"}`}>{y + 543}</span>
            <span className="text-sm">ค.ศ. {y}</span>
          </button>
        );
      })}
    </div>
  );
}
