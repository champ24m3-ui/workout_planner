// ขั้นท้ายของการตั้งค่า: บันทึกคำตอบ → สร้างร่าง (ไม่บันทึก) → พร้อมแล้ว → ปรับ → ใช้ตารางนี้
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, LoaderCircle, Plus, RefreshCw, Shuffle, Trash2 } from "lucide-react";
import { patchProfile } from "../../api/profile";
import { getEligibleExercises, patchUserEquipment } from "../../api/equipment";
import { addWeight } from "../../api/body";
import { createProgram, previewProgram } from "../../api/programs";
import { DAY_TYPES, dayTypeLabel } from "../../lib/dayTypes";
import { formatKg } from "../../lib/workoutLog";
import { LEVEL_LABELS, focusLabel } from "../../lib/labels";
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING } from "../../lib/ui";
import { ErrorBox } from "../Feedback";
import AddExerciseSheet from "../logger/AddExerciseSheet";

const YOGA_MAT = 9;

// บันทึกคำตอบลง backend (เฉพาะโหมดตั้งค่าเต็ม)
async function saveAnswers(answers, boot) {
  const profile = {
    name: answers.name.trim(),
    fitness_level: answers.level,
    primary_goal: answers.goal,
    workout_location: answers.location === "gym" ? "Gym" : "Home",
    days_per_week: answers.days,
    minutes_per_session: answers.minutes,
    birth_date: `${answers.birthYear}-01-01`,
    height_cm: answers.height,
  };
  if (answers.gender) profile.gender = answers.gender;
  await patchProfile(profile);

  const add = answers.equipment.filter((id) => !boot.owned.includes(id));
  const remove = boot.owned.filter((id) => !answers.equipment.includes(id));
  if (add.length || remove.length) await patchUserEquipment({ add, remove });

  // น้ำหนักเป็นประวัติ (แถวใหม่ทุกครั้ง) → บันทึกเฉพาะเมื่อเปลี่ยน
  if (boot.latestWeight !== answers.weight) await addWeight(answers.weight);
}

function previewOptions(answers, lifts, days) {
  const records = ["squat", "bench"]
    .filter((k) => lifts[k] && answers.records[k])
    .map((k) => ({ exercise_id: lifts[k].id, weight_kg: answers.records[k].kg, reps: answers.records[k].reps }));
  return {
    ...(days ? { days } : { split: answers.split }),
    ...(answers.focus.length ? { focus: answers.focus } : {}),
    ...(answers.stretch && answers.equipment.includes(YOGA_MAT) ? { stretch: true } : {}),
    ...(records.length ? { records } : {}),
  };
}

// exercise_order 1, 2, 3, … ในแต่ละวัน (ห้ามซ้ำ) — เรียกทุกครั้งที่แก้ และก่อน POST /programs
function renumber(exercises) {
  const next = {};
  return [...exercises]
    .sort((a, b) => a.day_order - b.day_order || a.exercise_order - b.exercise_order)
    .map((e) => {
      next[e.day_order] = (next[e.day_order] ?? 0) + 1;
      return { ...e, exercise_order: next[e.day_order] };
    });
}

// ถามก่อนทำสิ่งที่ทับของที่แก้เอง
function ConfirmDialog({ dialogRef, title, body, confirmLabel, onConfirm }) {
  return (
    <dialog ref={dialogRef} className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-sm border border-line-strong bg-surface p-5 text-fg backdrop:bg-ink/80">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-2 text-muted">{body}</p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" autoFocus onClick={() => dialogRef.current?.close()} className={BTN_SECONDARY}>
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={() => {
            dialogRef.current?.close();
            onConfirm();
          }}
          className={BTN_PRIMARY}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

function DayPlan({ items, exerciseMap, onRemove }) {
  const canRemove = items.length > 1; // แต่ละวันต้องเหลืออย่างน้อย 1 ท่า
  return (
    <ol className="divide-y divide-line border-y border-line">
      {items.map((item) => {
        const ex = exerciseMap.get(item.exercise_id);
        const weight = formatKg(item.target_weight);
        const name = ex?.exercise_name ?? `ท่า #${item.exercise_id}`;
        return (
          <li key={`${item.exercise_id}-${item.exercise_order}`} className="grid grid-cols-[2rem_minmax(0,1fr)_auto_2.75rem] items-center gap-3 py-2">
            <span className="font-display text-lg text-subtle">{String(item.exercise_order).padStart(2, "0")}</span>
            <span className="min-w-0">
              <span className="block truncate">{name}</span>
              {weight && <span className="text-sm text-brand">{weight}</span>}
            </span>
            <span className="font-display text-xl">
              {item.target_sets}×{item.rep_min === item.rep_max ? item.rep_min : `${item.rep_min}–${item.rep_max}`}
            </span>
            {canRemove ? (
              <button
                type="button"
                onClick={() => onRemove(item)}
                aria-label={`ลบ ${name}`}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-sm text-subtle hover:bg-surface hover:text-danger ${FOCUS_RING}`}
              >
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <span aria-hidden="true" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function PlanBuilder({ mode, answers, lifts, boot, onBack, onDone }) {
  const [status, setStatus] = useState("working"); // working | ready | review | error
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState(1);
  const [eligible, setEligible] = useState(null); // ท่าที่อุปกรณ์รองรับ (หลังบันทึกอุปกรณ์แล้ว)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [edited, setEdited] = useState(false); // ลบ/เพิ่มท่าเองแล้ว → สุ่มใหม่ต้องถามก่อน
  const [pendingDays, setPendingDays] = useState(null); // ประเภทวันที่รอยืนยันก่อนสร้างร่างใหม่
  const confirmRef = useRef(null);
  const started = useRef(false);

  const exerciseMap = useMemo(() => new Map(boot.exercises.map((e) => [e.exercise_id, e])), [boot.exercises]);

  const run = useCallback(async () => {
    setStatus("working");
    setError("");
    try {
      if (mode === "full") await saveAnswers(answers, boot);
      setDraft(await previewProgram(previewOptions(answers, lifts)));
      getEligibleExercises().then(setEligible, () => setEligible(null));
      setStatus("ready");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  }, [mode, answers, boot, lifts]);

  useEffect(() => {
    if (started.current) return; // กัน StrictMode เรียกซ้ำ
    started.current = true;
    run();
  }, [run]);

  async function regenerate(days) {
    setBusy(true);
    setError("");
    try {
      setDraft(await previewProgram(previewOptions(answers, lifts, days)));
      setEdited(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // สุ่มใหม่/เปลี่ยนประเภทวัน = ร่างใหม่ทั้งก้อน → ถ้าแก้เองไปแล้วให้ถามก่อน
  function askRegenerate(days) {
    if (!edited) return regenerate(days);
    setPendingDays(days);
    confirmRef.current?.showModal();
  }

  function setExercises(update) {
    setDraft((prev) => ({ ...prev, program: { ...prev.program, exercises: renumber(update(prev.program.exercises)) } }));
    setEdited(true);
  }

  function removeItem(item) {
    setExercises((list) => list.filter((e) => e !== item));
  }

  // ท่าใหม่: คัดลอก sets/reps/RPE/พัก จากท่าประเภทเดียวกันในวันนั้น · target_weight = null (ให้ผู้ใช้เลือกเอง)
  // ท่ายืดเหยียด (is_stretch) อยู่ท้ายวันเป็น cooldown → ท่าฝึกปกติแทรกก่อนช่วงยืด, ท่ายืดต่อท้ายสุด
  function addItems(dayOrder, ids) {
    const isStretch = (id) => Boolean(exerciseMap.get(id)?.is_stretch);
    setExercises((list) => {
      const sameDay = list.filter((e) => e.day_order === dayOrder).sort((a, b) => a.exercise_order - b.exercise_order);
      const added = ids.map((exercise_id, i) => {
        const kind = sameDay.filter((e) => isStretch(e.exercise_id) === isStretch(exercise_id));
        const template = kind[kind.length - 1] ?? sameDay[sameDay.length - 1];
        const anchor = kind.length ? template.exercise_order : isStretch(exercise_id) ? Infinity : 0;
        return {
          ...template,
          exercise_id,
          day_order: dayOrder,
          exercise_order: anchor + (i + 1) / 1000, // ชั่วคราว renumber() เรียงเป็น 1, 2, 3, … ให้
          target_weight: null,
        };
      });
      return [...list, ...added];
    });
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      // ส่งทั้งก้อน ห้ามเพิ่ม key · เรียงลำดับท่าใหม่ 1, 2, 3, … ทุกวัน
      const saved = await createProgram({ ...draft.program, exercises: renumber(draft.program.exercises) });
      onDone(saved.program_id);
    } catch (err) {
      setError(`บันทึกไม่สำเร็จ: ${err.message}`);
      setBusy(false);
    }
  }

  const backButton = (
    <button type="button" onClick={onBack} aria-label="ย้อนกลับ" className={`inline-flex h-11 w-11 items-center justify-center rounded-sm hover:bg-surface ${FOCUS_RING}`}>
      <ArrowLeft className="h-6 w-6" aria-hidden="true" />
    </button>
  );

  if (status === "working") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
        <LoaderCircle className="h-16 w-16 animate-spin text-brand" aria-hidden="true" />
        <p role="status" className="text-2xl font-bold">
          กำลังจัดตารางให้คุณ
        </p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="mx-auto max-w-md space-y-6 px-6 py-6">
        {backButton}
        <ErrorBox>{error}</ErrorBox>
        <button type="button" onClick={run} className={`${BTN_PRIMARY} w-full`}>
          <RefreshCw className="h-5 w-5" aria-hidden="true" />
          ลองอีกครั้ง
        </button>
      </main>
    );
  }

  const days = draft.days;
  const itemsOf = (d) =>
    draft.program.exercises.filter((e) => e.day_order === d).sort((a, b) => a.exercise_order - b.exercise_order);
  const perDay = itemsOf(1).length;

  if (status === "ready") {
    const peek = itemsOf(1).slice(0, 3);
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col px-6 py-6">
        {backButton}
        <section className="flex-1 pt-6">
          <p className="text-sm tracking-widest text-brand">พร้อมแล้ว</p>
          <h1 className="mt-1 font-display text-6xl leading-[0.9]">
            YOUR PLAN<span className="text-brand">.</span>
          </h1>
          <div className="mt-8 grid grid-cols-3 gap-1">
            {[
              [days.length, "วัน/สัปดาห์"],
              [perDay, "ท่า/วัน"],
              [LEVEL_LABELS[answers.level] ?? (mode === "program" ? LEVEL_LABELS[boot.profile.fitness_level] : "-"), "ระดับ"],
            ].map(([value, label]) => (
              <div key={label} className="bg-surface px-3 py-4 text-center">
                <p className={`font-display leading-none ${typeof value === "number" ? "text-4xl" : "text-xl"}`}>{value}</p>
                <p className="mt-1 text-xs text-muted">{label}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-muted">{focusLabel(draft.program.focus_area)}</p>
          <p className="mt-6 text-xs tracking-widest text-subtle">วันที่ 1 · {dayTypeLabel(days[0].day_type)}</p>
          <ul className="mt-2 space-y-1.5">
            {peek.map((item) => (
              <li key={item.exercise_order} className="text-lg">
                {exerciseMap.get(item.exercise_id)?.exercise_name}
              </li>
            ))}
            {perDay > peek.length && <li className="text-muted">+ อีก {perDay - peek.length} ท่า</li>}
          </ul>
        </section>
        <ErrorBox>{error}</ErrorBox>
        <div className="mt-6 grid gap-3">
          <button type="button" onClick={save} disabled={busy} className={`${BTN_PRIMARY} min-h-14 text-lg`}>
            {busy ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Check className="h-5 w-5" aria-hidden="true" />}
            ใช้ตารางนี้
          </button>
          <button type="button" onClick={() => setStatus("review")} disabled={busy} className={BTN_SECONDARY}>
            ดูและปรับตาราง
          </button>
        </div>
      </main>
    );
  }

  // review: ดูทีละวัน เปลี่ยนประเภทวัน / สุ่มท่าใหม่
  const current = days.find((d) => d.day_order === day) ?? days[0];
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col px-6 py-6">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setStatus("ready")} aria-label="ย้อนกลับ" className={`inline-flex h-11 w-11 items-center justify-center rounded-sm hover:bg-surface ${FOCUS_RING}`}>
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        <h1 className="font-display text-3xl">ปรับตาราง</h1>
      </div>

      <div role="tablist" aria-label="เลือกวัน" className="mt-4 grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d) => {
          const selected = d.day_order === current.day_order;
          return (
            <button
              key={d.day_order}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setDay(d.day_order)}
              className={`flex min-h-14 flex-col items-center justify-center ${FOCUS_RING} ${selected ? "bg-brand text-on-brand" : "bg-surface hover:bg-surface-2"}`}
            >
              <span className="font-display text-xl leading-none">{String(d.day_order).padStart(2, "0")}</span>
              <span className={`text-[11px] ${selected ? "" : "text-muted"}`}>{dayTypeLabel(d.day_type)}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-5 flex items-center justify-between gap-3">
        <span className="text-sm text-muted">วันที่ {current.day_order} เล่น</span>
        <select
          value={current.day_type}
          disabled={busy}
          onChange={(e) => askRegenerate(days.map((d) => (d.day_order === current.day_order ? e.target.value : d.day_type)))}
          className={`min-h-11 rounded-sm border border-line-strong bg-surface px-3 ${FOCUS_RING}`}
        >
          {DAY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      <div className={`mt-3 flex-1 transition-opacity ${busy ? "opacity-50" : ""}`} aria-busy={busy}>
        <DayPlan items={itemsOf(current.day_order)} exerciseMap={exerciseMap} onRemove={removeItem} />
        <button
          type="button"
          onClick={() => {
            if (!eligible) getEligibleExercises().then(setEligible, (err) => setError(err.message));
            setSheetOpen(true);
          }}
          disabled={busy}
          className={`mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-sm text-brand hover:bg-surface ${FOCUS_RING}`}
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          เพิ่มท่า
        </button>
      </div>

      <ErrorBox>{error}</ErrorBox>
      <div className="mt-6 grid grid-cols-[auto_1fr] gap-3">
        <button type="button" onClick={() => askRegenerate(days.map((d) => d.day_type))} disabled={busy} className={BTN_SECONDARY} aria-label="สุ่มท่าใหม่">
          <Shuffle className="h-5 w-5" aria-hidden="true" />
          สุ่มใหม่
        </button>
        <button type="button" onClick={save} disabled={busy} className={`${BTN_PRIMARY} min-h-14 text-lg`}>
          {busy ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Check className="h-5 w-5" aria-hidden="true" />}
          ใช้ตารางนี้
        </button>
      </div>

      <AddExerciseSheet
        open={sheetOpen}
        exercises={eligible ?? []}
        excludeIds={itemsOf(current.day_order).map((e) => e.exercise_id)}
        onClose={() => setSheetOpen(false)}
        onAdd={(ids) => addItems(current.day_order, ids)}
      />
      <ConfirmDialog
        dialogRef={confirmRef}
        title="สร้างตารางใหม่?"
        body="ท่าที่ลบ/เพิ่มเองจะหายไป"
        confirmLabel="สร้างใหม่"
        onConfirm={() => regenerate(pendingDays)}
      />
    </main>
  );
}
