// หน้าต่างเพิ่มท่าจากคลัง (เฉพาะท่าที่อุปกรณ์ของผู้ใช้รองรับ) — เลือกได้หลายท่า
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { muscleLabel, MUSCLE_LABELS } from "../../lib/labels";
import { BTN_PRIMARY, FOCUS_RING } from "../../lib/ui";

const GROUPS = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Core"];

export default function AddExerciseSheet({ open, exercises, excludeIds, onClose, onAdd }) {
  const ref = useRef(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(null);
  const [picked, setPicked] = useState([]);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((e) => !excludeIds.includes(e.exercise_id))
      .filter((e) => !group || e.muscle_group === group)
      .filter((e) => !q || e.exercise_name.toLowerCase().includes(q))
      .sort((a, b) => a.exercise_name.localeCompare(b.exercise_name));
  }, [exercises, excludeIds, group, query]);

  function close() {
    setPicked([]);
    setQuery("");
    onClose();
  }

  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-label="เพิ่มท่า"
      className="m-0 mt-auto h-[90dvh] max-h-none w-full max-w-none rounded-t-lg border-t border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/80 sm:mx-auto sm:max-w-md"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="font-display text-3xl">เพิ่มท่า</h2>
          <button type="button" onClick={close} aria-label="ปิด" className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 ${FOCUS_RING}`}>
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <label className="relative mx-4 mt-3 block">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาท่า"
            aria-label="ค้นหาท่า"
            className={`min-h-12 w-full rounded-full bg-ink pr-4 pl-10 text-base placeholder:text-subtle ${FOCUS_RING}`}
          />
        </label>
        <div className="mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {[null, ...GROUPS].map((g) => (
            <button
              key={g ?? "all"}
              type="button"
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
              className={`min-h-9 shrink-0 rounded-full px-4 text-sm ${FOCUS_RING} ${group === g ? "bg-brand text-on-brand" : "bg-surface-2 text-muted"}`}
            >
              {g ? MUSCLE_LABELS[g] : "ทั้งหมด"}
            </button>
          ))}
        </div>
        <ul className="mt-2 flex-1 divide-y divide-line overflow-y-auto px-4">
          {list.length === 0 && <li className="py-8 text-center text-muted">ไม่พบท่า</li>}
          {list.map((e) => {
            const selected = picked.includes(e.exercise_id);
            return (
              <li key={e.exercise_id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPicked(selected ? picked.filter((id) => id !== e.exercise_id) : [...picked, e.exercise_id])}
                  className={`flex min-h-14 w-full items-center gap-3 py-2 text-left ${FOCUS_RING}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{e.exercise_name}</span>
                    <span className="text-sm text-muted">{muscleLabel(e.muscle_group)}</span>
                  </span>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${selected ? "border-brand bg-brand text-on-brand" : "border-line-strong"}`}>
                    {selected && <Check className="h-4 w-4" aria-hidden="true" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => {
              onAdd(picked);
              close();
            }}
            className={`${BTN_PRIMARY} min-h-14 w-full`}
          >
            {picked.length ? `เพิ่ม ${picked.length} ท่า` : "เลือกท่า"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
