// การ์ดท่าใน Logger: ตาราง SET · ครั้งก่อน · KG · REPS · RPE · ✓
// ✓ แถวที่ยังไม่บันทึก = บันทึก (ช่องว่างใช้ค่าครั้งก่อน) · แตะแถวที่บันทึกแล้ว = แก้/ลบ
// ปัดแถวไปทางซ้าย = โชว์ปุ่ม "ลบ set" (ทั้งแถวว่างและแถวที่บันทึกแล้ว)
import { useRef, useState } from "react";
import { Check, LoaderCircle, Plus, Timer, Trash2, TrendingDown, TrendingUp, X } from "lucide-react";
import { addSets, deleteSet, patchSet } from "../../api/sessions";
import { formatRest, toNumber } from "../../lib/format";
import { createPayload, nextSetNumber, parseSetForm, patchPayload } from "../../lib/workoutLog";
import { FOCUS_RING } from "../../lib/ui";
import RpeSheet from "./RpeSheet";

const GRID = "grid grid-cols-[2rem_minmax(0,1fr)_3.75rem_3.25rem_3rem_2.75rem] items-center gap-1.5";
const CELL_INPUT = `h-11 w-full min-w-0 rounded-sm bg-ink text-center text-base text-fg placeholder:text-subtle ${FOCUS_RING}`;

const num = (v) => (v === null || v === undefined ? "" : String(toNumber(v)));
const prevText = (s) => (s ? `${toNumber(s.actual_weight) ?? "BW"} × ${s.actual_reps}` : null);
const SWIPE = 104; // px ที่แถวเลื่อนไปเมื่อเปิดปุ่มลบ

// id ของแถวว่าง (ไม่ซ้ำทั้งแอป) — ตัวนับระดับไฟล์ ไม่อ่าน ref ระหว่าง render
let blankSeq = 0;
const newBlanks = (count) => Array.from({ length: count }, () => ++blankSeq);

function SetRow({ n, saved, previous, target, onSave, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ kg: "", reps: "", rpe: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dx, setDx] = useState(0); // 0 = ปิด, -SWIPE = เปิดปุ่มลบ
  const [dragging, setDragging] = useState(false);
  const [rpeOpen, setRpeOpen] = useState(false);
  const drag = useRef(null);
  const swallowClick = useRef(false);
  const open = !saved || editing;

  function onPointerDown(e) {
    swallowClick.current = false;
    if (busy || editing) return;
    drag.current = { x: e.clientX, y: e.clientY, base: dx, moved: false };
  }

  function onPointerMove(e) {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(mx) < 8) return;
      if (Math.abs(e.clientY - d.y) > Math.abs(mx)) {
        drag.current = null; // เลื่อนขึ้นลง = scroll หน้า ไม่ใช่ปัด
        return;
      }
      d.moved = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDx(Math.min(0, Math.max(-SWIPE * 1.5, d.base + mx)));
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    swallowClick.current = true; // การปัดไม่นับเป็นการแตะปุ่มในแถว
    setDragging(false);
    setDx((x) => (x < -SWIPE / 2 ? -SWIPE : 0));
  }

  function onClickCapture(e) {
    // แตะแถวที่เปิดปุ่มลบอยู่ = ปิดกลับ ไม่ทำอย่างอื่น
    if (swallowClick.current || dx !== 0) {
      e.preventDefault();
      e.stopPropagation();
      if (!swallowClick.current) setDx(0);
      swallowClick.current = false;
    }
  }

  function startEdit() {
    setForm({ kg: num(saved.actual_weight), reps: String(saved.actual_reps), rpe: num(saved.rpe) });
    setError("");
    setEditing(true);
  }

  async function submit() {
    // ช่องว่าง → ใช้ค่าครั้งก่อน (หรือน้ำหนักเป้าหมาย) ตามที่แสดงเป็น placeholder
    const raw = {
      actual_weight: form.kg || (saved ? "" : num(target.suggested ?? previous?.actual_weight ?? target.weight)),
      actual_reps: form.reps || (saved ? "" : previous ? String(previous.actual_reps) : ""),
      rpe: form.rpe,
    };
    const { values, error: formError } = parseSetForm(raw);
    if (formError) return setError(formError);
    setBusy(true);
    setError("");
    try {
      if (saved) {
        const changes = patchPayload({ actual_weight: values.actual_weight, actual_reps: values.actual_reps, rpe: values.rpe }, saved);
        if (Object.keys(changes).length) await onSave(changes, saved);
        setEditing(false);
      } else {
        const { actual_weight, actual_reps, rpe } = values;
        await onSave(createPayload({ actual_weight, actual_reps, rpe }), null);
        setForm({ kg: "", reps: "", rpe: "" });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await onDelete(saved);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      setDx(0);
    }
  }

  // น้ำหนักที่ระบบแนะนำมาก่อน แล้วค่อยครั้งก่อน แล้วค่อยเป้าในโปรแกรม
  const weightHint = num(target.suggested ?? previous?.actual_weight ?? target.weight) || "kg";
  const repsHint = previous ? String(previous.actual_reps) : target.reps;

  return (
    <li className="relative overflow-hidden rounded-sm">
      {dx !== 0 && (
        <div className="absolute inset-y-0 right-0 flex items-center pr-1">
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className={`flex h-11 items-center gap-1.5 rounded-full bg-danger px-4 text-sm font-semibold text-on-brand ${FOCUS_RING}`}
            style={{ width: SWIPE - 8 }}
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
            ลบ set
          </button>
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
        style={{ transform: `translateX(${dx}px)` }}
        className={`${GRID} relative touch-pan-y rounded-sm py-1 ${dragging ? "" : "transition-transform duration-200"} ${saved && !editing ? "bg-surface-2" : "bg-surface"}`}
      >
        {editing ? (
          <button type="button" onClick={remove} disabled={busy} aria-label={`ลบ set ${n}`} className={`flex h-11 items-center justify-center rounded-sm text-danger hover:bg-danger-bg ${FOCUS_RING}`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <span className="text-center font-display text-lg">{n}</span>
        )}
        <span className="truncate text-sm text-subtle">{prevText(previous) ?? "ครั้งแรก"}</span>

        {open ? (
          <>
            <input aria-label={`set ${n} น้ำหนัก kg`} inputMode="decimal" value={form.kg} placeholder={weightHint} onChange={(e) => setForm({ ...form, kg: e.target.value })} className={CELL_INPUT} />
            <input aria-label={`set ${n} จำนวนครั้ง`} inputMode="numeric" value={form.reps} placeholder={repsHint} onChange={(e) => setForm({ ...form, reps: e.target.value })} className={CELL_INPUT} />
            <button type="button" onClick={() => setRpeOpen(true)} aria-label={`set ${n} RPE ${form.rpe || "ยังไม่ใส่"} แตะเพื่อเลือก`} className={`h-11 w-full min-w-0 rounded-sm bg-ink text-center ${FOCUS_RING} ${form.rpe ? "text-base text-fg" : "text-xs text-subtle"}`}>
              {form.rpe || "RPE"}
            </button>
          </>
        ) : (
          <button type="button" onClick={startEdit} aria-label={`แก้ set ${n}`} className={`col-span-3 grid h-11 grid-cols-[3.75rem_3.25rem_3rem] gap-1.5 text-center ${FOCUS_RING}`}>
            <span className="self-center font-display text-xl">{toNumber(saved.actual_weight) ?? "BW"}</span>
            <span className="self-center font-display text-xl">{saved.actual_reps}</span>
            <span className="self-center text-sm text-muted">{num(saved.rpe) || "-"}</span>
          </button>
        )}

        {editing ? (
          <span className="flex flex-col gap-0.5">
            <button type="button" onClick={submit} disabled={busy} aria-label={`บันทึกการแก้ set ${n}`} className={`flex h-[1.3rem] items-center justify-center rounded-sm bg-brand text-on-brand ${FOCUS_RING}`}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setEditing(false)} aria-label="ยกเลิกการแก้" className={`flex h-[1.3rem] items-center justify-center rounded-sm bg-surface-2 ${FOCUS_RING}`}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={saved ? startEdit : submit}
            disabled={busy}
            aria-label={saved ? `set ${n} บันทึกแล้ว แตะเพื่อแก้` : `บันทึก set ${n}`}
            aria-pressed={Boolean(saved)}
            className={`flex h-11 items-center justify-center rounded-sm border transition-colors duration-150 ${FOCUS_RING} ${
              saved ? "border-done bg-done text-on-brand" : "border-line-strong hover:border-brand"
            }`}
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className={`h-5 w-5 ${saved ? "" : "text-subtle"}`} aria-hidden="true" />}
          </button>
        )}
      </div>
      {rpeOpen && (
        <RpeSheet
          value={form.rpe}
          onClose={() => setRpeOpen(false)}
          onDone={(rpe) => {
            setForm((f) => ({ ...f, rpe }));
            setRpeOpen(false);
          }}
        />
      )}
      {error && (
        <p role="alert" className="px-1 pb-1 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

// item = ท่าตามโปรแกรม (program_exercise) หรือ null ถ้าเป็นท่าที่เพิ่มเอง
// onRemove: เอาท่านี้ออกจากการฝึกครั้งนี้ (Logger ถามยืนยันถ้ามี set แล้ว)
// เหตุผลสั้น ๆ ตามกฎเดียวกับ backend/suggestions.py (เหตุผลเต็มของ backend ยาวเกินสำหรับการ์ด)
function shortReason(s, item) {
  const reps = s.last_reps;
  const rpe = s.last_rpe == null ? null : toNumber(s.last_rpe);
  if (s.change_percent < 0) return `ครั้งก่อนหมดแรง ได้แค่ ${reps} ครั้ง`;
  const parts = [];
  if (item && reps > item.rep_max) parts.push(`ได้ ${reps} ครั้ง เกินเป้า`);
  if (rpe != null && item?.target_rpe != null && rpe < toNumber(item.target_rpe)) parts.push(`เบาไป (RPE ${rpe})`);
  return parts.length ? `ครั้งก่อน${parts.join(" และ")}` : "";
}

// ปรับ: "↗ เพิ่มเป็น 90 kg" สีเขียว + บรรทัดเล็ก "ครั้งก่อนเบาไป (RPE 6)" / "↘ ลดเป็น …" สีแดง · เท่าเดิม: "ใช้น้ำหนักเดิม 73 kg" สีเทา
function SuggestionLine({ suggestion, item }) {
  const percent = suggestion.change_percent;
  const weight = toNumber(suggestion.suggested_weight);
  if (percent === 0) return <p className="text-sm font-medium text-muted">ใช้น้ำหนักเดิม {weight} kg</p>;
  const Icon = percent > 0 ? TrendingUp : TrendingDown;
  const reason = shortReason(suggestion, item);
  return (
    <p className={`text-sm ${percent > 0 ? "text-brand" : "text-danger"}`}>
      <Icon className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden="true" />
      <span className="font-medium">{percent > 0 ? "เพิ่ม" : "ลด"}เป็น {weight} kg</span>
      {reason && <span className="block text-xs text-muted">{reason}</span>}
    </p>
  );
}

// suggestion = คำแนะนำน้ำหนักจาก GET /programs/{id}/suggestions (null ถ้าไม่มีประวัติ)
export default function ExerciseCard({ exercise, exerciseId, item, sets, previousSets, suggestion = null, sessionId, onSession, onReload, onRest, onRemove }) {
  const target = {
    sets: item?.target_sets ?? 3,
    reps: item ? `${item.rep_min}–${item.rep_max}` : "ครั้ง",
    weight: item?.target_weight ?? null,
    rest: item?.target_rest_seconds ?? 90,
    suggested: suggestion?.suggested_weight ?? null,
  };
  // แถวว่าง: แต่ละแถวมี id ของตัวเอง ปัดลบแถวไหนก็หายแถวนั้น (ตัวเลขที่พิมพ์ไว้ในแถวอื่นไม่เลื่อน)
  const [blanks, setBlanks] = useState(() => newBlanks(Math.max(target.sets - sets.length, 0)));
  const dropBlank = (id) => setBlanks((b) => b.filter((x) => x !== id));
  const savedSorted = [...sets].sort((x, y) => x.set_number - y.set_number || x.set_log_id - y.set_log_id);
  const maxSaved = Math.max(0, ...sets.map((s) => s.set_number));
  const done = sets.length;

  async function save(payload, saved, blankId) {
    if (saved) {
      onSession(await patchSet(sessionId, saved.set_log_id, payload));
      return;
    }
    const setNumber = nextSetNumber(sets); // สูงสุด + 1 (ห้ามใช้จำนวน set + 1)
    try {
      onSession(
        await addSets(sessionId, [
          { exercise_id: exerciseId, program_exercise_id: item?.program_exercise_id ?? null, set_number: setNumber, ...payload },
        ]),
      );
      dropBlank(blankId); // แถวว่างนี้กลายเป็นแถวที่บันทึกแล้ว
      onRest(target.rest);
    } catch (err) {
      if (err.status === 409) {
        await onReload();
        throw new Error(`set ที่ ${setNumber} ของท่านี้มีอยู่แล้ว — โหลดใหม่ให้แล้ว`, { cause: err });
      }
      throw err;
    }
  }

  async function removeSaved(saved) {
    await deleteSet(sessionId, saved.set_log_id); // 204 · แถวหายไปเลย ไม่กลายเป็นแถวว่าง
    await onReload();
  }

  // แถวที่บันทึกแล้ว (เรียงตามเลข set) ตามด้วยแถวว่าง
  const rowsList = [
    ...savedSorted.map((saved) => ({ key: `s${saved.set_log_id}`, n: saved.set_number, saved, blankId: null })),
    ...blanks.map((id, i) => ({ key: `p${id}`, n: maxSaved + i + 1, saved: null, blankId: id })),
  ];

  return (
    <li className="space-y-2 rounded-sm bg-surface p-3">
      <div className="flex items-start justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 className="text-lg font-medium leading-snug">{exercise?.exercise_name ?? `ท่า #${exerciseId}`}</h2>
          {suggestion && <SuggestionLine suggestion={suggestion} item={item} />}
        </div>
        <div className="flex shrink-0 items-start gap-1">
          <p className={`pt-2 font-display text-2xl leading-none ${done >= target.sets ? "text-done" : "text-subtle"}`} aria-label={`ทำแล้ว ${done} จาก ${target.sets} set`}>
            {done}/{target.sets}
          </p>
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove({ item, exerciseId, sets, name: exercise?.exercise_name ?? `ท่า #${exerciseId}` })}
              aria-label={`เอา ${exercise?.exercise_name ?? "ท่านี้"} ออกจากการฝึกครั้งนี้`}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-sm text-subtle hover:bg-surface-2 hover:text-danger ${FOCUS_RING}`}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className={`${GRID} px-0 text-[11px] tracking-wider text-subtle`} aria-hidden="true">
        <span className="text-center">SET</span>
        <span>ครั้งก่อน</span>
        <span className="text-center">KG</span>
        <span className="text-center">REPS</span>
        <span className="text-center">RPE</span>
        <span className="text-center">✓</span>
      </div>

      <ol className="space-y-1">
        {rowsList.map((r, i) => (
          <SetRow
            key={r.key}
            n={r.n}
            saved={r.saved}
            previous={previousSets[i] ?? null}
            target={target}
            onSave={(payload, saved) => save(payload, saved, r.blankId)}
            onDelete={() => (r.saved ? removeSaved(r.saved) : dropBlank(r.blankId))}
          />
        ))}
      </ol>

      <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
        <button type="button" onClick={() => setBlanks((b) => [...b, ...newBlanks(1)])} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-sm bg-surface-2 text-sm font-medium hover:bg-line-strong ${FOCUS_RING}`}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          เพิ่ม set
        </button>
        <button type="button" onClick={() => onRest(target.rest)} aria-label={`เริ่มจับเวลาพัก ${formatRest(target.rest)}`} className={`flex min-h-11 items-center gap-1.5 rounded-sm bg-surface-2 px-4 text-sm hover:bg-line-strong ${FOCUS_RING}`}>
          <Timer className="h-4 w-4" aria-hidden="true" />
          {Math.floor(target.rest / 60)}:{String(target.rest % 60).padStart(2, "0")}
        </button>
      </div>
    </li>
  );
}
