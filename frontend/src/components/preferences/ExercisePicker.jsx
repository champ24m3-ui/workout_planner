// รายการท่าให้เลือก "ชอบ" / "ไม่เอา" — ใช้ทั้งขั้นตั้งค่า (เก็บไว้ก่อน) และหน้าตั้งค่า (บันทึกทันที)
// prefs: { [exercise_id]: "favorite" | "excluded" } · onToggle(exercise, type) กดค่าที่เลือกอยู่ซ้ำ = ยกเลิก
import { useState } from "react";
import { Ban, Heart, LoaderCircle, Search, X } from "lucide-react";
import { MUSCLE_LABELS, muscleLabel } from "../../lib/labels";
import { FOCUS_RING, INPUT } from "../../lib/ui";

const MUSCLE_ORDER = Object.keys(MUSCLE_LABELS);
const order = (group) => (MUSCLE_ORDER.includes(group) ? MUSCLE_ORDER.indexOf(group) : MUSCLE_ORDER.length);

const FILTERS = [
  { value: "all", label: "ทั้งหมด" },
  { value: "favorite", label: "ชอบ" },
  { value: "excluded", label: "ไม่เอา" },
];

// ปุ่มมีทั้งไอคอนและข้อความ (ไม่ใช้สีอย่างเดียวบอกสถานะ) · สูง 44px
function Toggle({ type, active, busy, disabled, onClick, name }) {
  const favorite = type === "favorite";
  const Icon = favorite ? Heart : Ban;
  const label = favorite ? "ชอบ" : "ไม่เอา";
  const on = favorite ? "border-brand bg-brand text-on-brand" : "border-danger bg-danger-bg text-danger";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      aria-label={`${label} ${name}`}
      className={`inline-flex min-h-11 min-w-[4.75rem] items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING} ${
        active ? on : "border-line-strong text-muted hover:border-fg hover:text-fg"
      }`}
    >
      {busy ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <Icon className="h-4 w-4" fill={active && favorite ? "currentColor" : "none"} aria-hidden="true" />
      )}
      {label}
    </button>
  );
}

function Row({ exercise, type, busy, disabled, onToggle }) {
  const name = exercise.exercise_name;
  return (
    <li
      className={`flex min-h-16 items-center gap-3 border-l-[3px] py-2 pl-3 transition-colors duration-150 ${
        type === "favorite" ? "border-brand" : type === "excluded" ? "border-danger" : "border-transparent"
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className={`block leading-snug ${type === "excluded" ? "text-subtle line-through" : ""}`}>{name}</span>
        {type && (
          <span className={`text-xs ${type === "favorite" ? "text-brand" : "text-danger"}`}>
            {type === "favorite" ? "ระบบเลือกท่านี้ก่อน" : "ไม่ใส่ในตาราง"}
          </span>
        )}
      </span>
      <Toggle type="favorite" name={name} active={type === "favorite"} busy={busy === "favorite"} disabled={disabled} onClick={() => onToggle(exercise, "favorite")} />
      <Toggle type="excluded" name={name} active={type === "excluded"} busy={busy === "excluded"} disabled={disabled} onClick={() => onToggle(exercise, "excluded")} />
    </li>
  );
}

export default function ExercisePicker({ exercises, prefs, onToggle, pending = null, stickyTop = "top-0" }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("all");

  const counts = { all: exercises.length, favorite: 0, excluded: 0 };
  for (const e of exercises) if (prefs[e.exercise_id]) counts[prefs[e.exercise_id]] += 1;

  const text = query.trim().toLowerCase();
  // ผ่านตัวกรองสถานะ + คำค้นแล้ว → นับต่อส่วน (ตัวเลขบนปุ่มหมวด) แล้วค่อยกรองตามส่วน
  const matching = exercises.filter(
    (e) => (filter === "all" || prefs[e.exercise_id] === filter) && (!text || e.exercise_name.toLowerCase().includes(text)),
  );
  const perMuscle = {};
  for (const e of exercises) perMuscle[e.muscle_group ?? "-"] ??= 0;
  for (const e of matching) perMuscle[e.muscle_group ?? "-"] += 1;
  const muscles = Object.keys(perMuscle).sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  const shown = muscle === "all" ? matching : matching.filter((e) => (e.muscle_group ?? "-") === muscle);
  const groups = {};
  for (const e of shown) (groups[e.muscle_group ?? "-"] ??= []).push(e);
  const names = Object.keys(groups).sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  for (const g of names) groups[g].sort((a, b) => a.exercise_name.localeCompare(b.exercise_name));

  return (
    <div>
      <div role="group" aria-label="แสดงท่า" className="grid grid-cols-3 gap-1 rounded-sm bg-surface p-1">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={`min-h-11 rounded-sm text-sm font-semibold transition-colors duration-150 ${FOCUS_RING} ${
              filter === f.value ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
            }`}
          >
            {f.label} <span className="tabular-nums text-subtle">{counts[f.value]}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-subtle">แสดงเฉพาะท่าที่ใช้อุปกรณ์ที่คุณมี (ไม่รวมท่ายืดเหยียด)</p>

      {/* ค้นหา + หมวดค้างไว้ด้านบนตอนเลื่อน */}
      <div className={`sticky ${stickyTop} z-[5] -mx-1 mt-3 space-y-3 bg-ink/95 px-1 pb-3 pt-1 backdrop-blur`}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาท่า เช่น Squat, Press"
            aria-label="ค้นหาท่า"
            enterKeyHint="search"
            className={`${INPUT} pl-10 pr-12`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="ล้างคำค้นหา"
              className={`absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm text-muted hover:text-fg ${FOCUS_RING}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {/* หมวดตามส่วนของร่างกาย: แถวเดียวเลื่อนซ้าย-ขวาได้ ไม่กินที่ตอนค้างด้านบน */}
        <div className="relative -mx-1">
          <div role="group" aria-label="ส่วนของร่างกาย" className="flex snap-x gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {["all", ...muscles].map((m) => {
              const active = muscle === m;
              const count = m === "all" ? matching.length : perMuscle[m];
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMuscle(m)}
                  aria-pressed={active}
                  className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors duration-150 ${FOCUS_RING} ${
                    active ? "border-brand bg-brand text-on-brand" : "border-line-strong text-muted hover:text-fg"
                  }`}
                >
                  {m === "all" ? "ทุกส่วน" : muscleLabel(m) ?? m}
                  <span className={`tabular-nums ${active ? "" : "text-subtle"}`}>{count}</span>
                </button>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-ink" aria-hidden="true" />
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        ชอบ {counts.favorite} ท่า ไม่เอา {counts.excluded} ท่า
      </p>

      {names.length === 0 && (
        <div className="py-10 text-center text-muted">
          {text ? (
            <>
              <p>ไม่พบท่าที่ชื่อมี “{query.trim()}”</p>
              <p className="mt-1 text-sm">ลองพิมพ์คำสั้นลง เช่น Squat หรือ Curl</p>
            </>
          ) : muscle !== "all" && perMuscle[muscle] === 0 && filter !== "all" ? (
            <p>ส่วน{muscleLabel(muscle) ?? muscle}ยังไม่มีท่าใน “{FILTERS.find((f) => f.value === filter).label}”</p>
          ) : filter === "favorite" ? (
            <p>ยังไม่มีท่าที่ชอบ กด “ชอบ” ที่ท่าในแท็บทั้งหมด</p>
          ) : filter === "excluded" ? (
            <p>ยังไม่มีท่าที่ไม่เอา</p>
          ) : (
            <p>ไม่มีท่าสำหรับอุปกรณ์ที่เลือก</p>
          )}
        </div>
      )}

      <div className="space-y-6">
        {names.map((group) => (
          <section key={group} aria-labelledby={`muscle-${group}`}>
            <h3 id={`muscle-${group}`} className={`${muscle === "all" ? "" : "sr-only"} mb-1 flex items-baseline gap-2 text-xs font-bold tracking-widest text-subtle`}>
              {muscleLabel(group) ?? group}
              <span className="font-normal">{groups[group].length}</span>
            </h3>
            <ul className="divide-y divide-line border-y border-line">
              {groups[group].map((e) => (
                <Row
                  key={e.exercise_id}
                  exercise={e}
                  type={prefs[e.exercise_id]}
                  busy={pending?.id === e.exercise_id ? pending.type : null}
                  disabled={pending?.id === e.exercise_id}
                  onToggle={onToggle}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
