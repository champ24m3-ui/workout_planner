// ท่าที่ชอบ / ไม่เอา: ชอบ = generator เลือกก่อนท่าอื่นในกลุ่มเดียวกัน · ไม่เอา = ไม่เลือกเลย
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Ban, Heart, Search } from "lucide-react";
import { getEligibleExercises } from "../api/equipment";
import { clearPreference, getPreferences, setPreference } from "../api/preferences";
import { MUSCLE_LABELS, muscleLabel } from "../lib/labels";
import { FOCUS_RING, INPUT } from "../lib/ui";
import { ErrorBox, Spinner } from "../components/Feedback";

const FILTERS = [
  { value: "all", label: "ทั้งหมด" },
  { value: "favorite", label: "ชอบ" },
  { value: "excluded", label: "ไม่เอา" },
];
const MUSCLE_ORDER = Object.keys(MUSCLE_LABELS);
const order = (group) => (MUSCLE_ORDER.includes(group) ? MUSCLE_ORDER.indexOf(group) : MUSCLE_ORDER.length);

function ToggleButton({ active, onClick, disabled, label, icon: Icon, activeClass }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm transition-colors duration-150 disabled:opacity-50 ${FOCUS_RING} ${
        active ? activeClass : "text-subtle hover:bg-surface-2 hover:text-fg"
      }`}
    >
      <Icon className="h-5 w-5" fill={active && Icon === Heart ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}

export default function ExercisePreferences() {
  const [exercises, setExercises] = useState(null);
  const [prefs, setPrefs] = useState({}); // exercise_id → "favorite" | "excluded"
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(null); // exercise_id ที่กำลังบันทึก
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([getEligibleExercises(), getPreferences()])
      .then(([eligible, saved]) => {
        if (cancelled) return;
        // ท่าที่ตั้งไว้แต่เอาอุปกรณ์ออกไปแล้ว ก็ยังแสดง ให้ยกเลิกได้
        const ids = new Set(eligible.map((e) => e.exercise_id));
        const extra = saved.filter((p) => !ids.has(p.exercise_id));
        setExercises([...eligible.filter((e) => !e.is_stretch), ...extra]);
        setPrefs(Object.fromEntries(saved.map((p) => [p.exercise_id, p.preference_type])));
      })
      .catch((err) => !cancelled && setLoadError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(exercise, type) {
    const id = exercise.exercise_id;
    const next = prefs[id] === type ? null : type; // กดค่าที่เลือกอยู่ซ้ำ = ยกเลิก
    setBusy(id);
    setError("");
    try {
      if (next) await setPreference(id, next);
      else await clearPreference(id);
      setPrefs((prev) => {
        const copy = { ...prev };
        if (next) copy[id] = next;
        else delete copy[id];
        return copy;
      });
    } catch (err) {
      setError(`${exercise.exercise_name}: ${err.message}`);
    } finally {
      setBusy(null);
    }
  }

  const heading = (
    <>
      <Link to="/settings" className={`inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-fg ${FOCUS_RING}`}>
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        ตั้งค่า
      </Link>
      <h1>
        <span className="block font-display text-6xl leading-[0.9]">EXERCISES</span>
        <span className="mt-1 block text-lg font-bold">ท่าที่ชอบ / ไม่เอา</span>
      </h1>
    </>
  );

  if (loadError) return <div className="space-y-5">{heading}<ErrorBox>{loadError}</ErrorBox></div>;
  if (!exercises) return <div className="space-y-5">{heading}<Spinner /></div>;

  const counts = { all: exercises.length, favorite: 0, excluded: 0 };
  for (const type of Object.values(prefs)) counts[type] += 1;

  const text = query.trim().toLowerCase();
  const shown = exercises.filter(
    (e) => (filter === "all" || prefs[e.exercise_id] === filter) && (!text || e.exercise_name.toLowerCase().includes(text)),
  );
  const groups = {};
  for (const e of shown) (groups[e.muscle_group ?? "-"] ??= []).push(e);
  const groupNames = Object.keys(groups).sort((a, b) => order(a) - order(b) || a.localeCompare(b));

  return (
    <div className="space-y-5">
      {heading}

      <ul className="space-y-1 text-sm text-muted">
        <li className="flex items-center gap-2">
          <Heart className="h-4 w-4 text-brand" fill="currentColor" aria-hidden="true" />
          ชอบ: ระบบเลือกท่านี้ก่อนท่าอื่นในกลุ่มเดียวกัน
        </li>
        <li className="flex items-center gap-2">
          <Ban className="h-4 w-4 text-danger" aria-hidden="true" />
          ไม่เอา: ระบบจะไม่ใส่ท่านี้ในโปรแกรม
        </li>
        <li>มีผลตอนสร้างโปรแกรมครั้งต่อไป โปรแกรมที่บันทึกแล้วไม่เปลี่ยน</li>
      </ul>

      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาท่า"
            aria-label="ค้นหาท่า"
            className={`${INPUT} pl-10`}
          />
        </div>
        <div role="group" aria-label="แสดง" className="flex gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              aria-pressed={filter === f.value}
              className={`min-h-11 rounded-sm px-4 text-sm font-semibold transition-colors duration-150 ${FOCUS_RING} ${
                filter === f.value ? "bg-brand text-on-brand" : "border border-line-strong bg-surface text-fg hover:bg-surface-2"
              }`}
            >
              {f.label} {counts[f.value]}
            </button>
          ))}
        </div>
      </div>

      <ErrorBox>{error}</ErrorBox>

      {groupNames.length === 0 && (
        <p className="text-muted">{filter === "all" ? "ไม่พบท่าที่ค้นหา" : "ยังไม่มีท่าในรายการนี้"}</p>
      )}

      {groupNames.map((group) => (
        <section key={group}>
          <h2 className="mb-1 text-sm font-bold text-muted">{muscleLabel(group) ?? group}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {groups[group].map((e) => {
              const type = prefs[e.exercise_id];
              return (
                <li key={e.exercise_id} className="flex min-h-12 items-center gap-1 py-1">
                  <span className={`mr-auto ${type === "excluded" ? "text-subtle line-through" : ""}`}>{e.exercise_name}</span>
                  <ToggleButton
                    icon={Heart}
                    label={`ชอบ ${e.exercise_name}`}
                    active={type === "favorite"}
                    activeClass="text-brand hover:bg-surface-2"
                    disabled={busy === e.exercise_id}
                    onClick={() => toggle(e, "favorite")}
                  />
                  <ToggleButton
                    icon={Ban}
                    label={`ไม่เอา ${e.exercise_name}`}
                    active={type === "excluded"}
                    activeClass="text-danger hover:bg-surface-2"
                    disabled={busy === e.exercise_id}
                    onClick={() => toggle(e, "excluded")}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
