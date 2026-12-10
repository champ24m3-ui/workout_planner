// หน้าระหว่างฝึก /logger?programId=&day=&sessionId= (เต็มจอ ไม่มีเมนูล่าง)
// เปิดจากปุ่ม START → สร้าง session ทันที (นาฬิกาเริ่มเดิน) แล้วใส่ sessionId ใน URL กัน refresh สร้างซ้ำ
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, LoaderCircle, Plus, Timer, Trash2, X } from "lucide-react";
import { getProgram, getSuggestions } from "../api/programs";
import { getEligibleExercises, getExercises } from "../api/equipment";
import { createSession, deleteSet, deleteSession, getSession, listSessions, patchSession } from "../api/sessions";
import { clearActiveWorkout, getActiveWorkout, saveActiveWorkout, workoutUrl } from "../lib/activeWorkout";
import { Elapsed } from "../components/ActiveWorkoutBar";
import { programDayLabels } from "../lib/dayTypes";
import { localDate, localDateTime } from "../lib/format";
import { durationMinutes, sessionVolume } from "../lib/workoutLog";
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING } from "../lib/ui";
import ExerciseCard from "../components/logger/ExerciseCard";
import AddExerciseSheet from "../components/logger/AddExerciseSheet";
import { ErrorBox, Spinner } from "../components/Feedback";

// StrictMode เรียก effect 2 ครั้งตอน dev → ใช้ promise เดียวกันต่อ (programId, day)
const starting = new Map();
function startOnce(programId) {
  const key = `${programId}`;
  if (!starting.has(key)) {
    const now = new Date(); // start_time ต้องเป็นวันเดียวกับ session_date
    const promise = createSession({ session_date: localDate(now), program_id: Number(programId), start_time: localDateTime(now) });
    starting.set(key, promise);
    promise.finally(() => setTimeout(() => starting.delete(key), 2000));
  }
  return starting.get(key);
}

// set ของครั้งก่อน (session ล่าสุดที่มีท่านั้น) → { exercise_id: [set เรียงตามเลข set] }
async function loadPrevious(currentId) {
  const headers = (await listSessions()).filter((s) => s.session_id !== currentId).slice(0, 8);
  const details = await Promise.all(headers.map((h) => getSession(h.session_id).catch(() => null)));
  const map = {};
  for (const d of details) {
    if (!d) continue;
    const byExercise = {};
    for (const s of d.sets) (byExercise[s.exercise_id] ??= []).push(s);
    for (const [id, sets] of Object.entries(byExercise)) {
      if (!map[id]) map[id] = sets.sort((a, b) => a.set_number - b.set_number);
    }
  }
  return map;
}

function RestBar({ rest, onClose, onAdd }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  const progress = Math.min(100, ((rest.total - left) / rest.total) * 100);
  return (
    <div role="timer" aria-live="polite" className="sticky bottom-4 z-20 overflow-hidden rounded-sm border border-line-strong bg-surface-2">
      <div className="absolute inset-y-0 left-0 bg-brand/15 transition-[width] duration-300" style={{ width: `${progress}%` }} aria-hidden="true" />
      <div className="relative flex items-center gap-3 px-4 py-2">
        <Timer className={`h-5 w-5 ${left ? "text-muted" : "text-brand"}`} aria-hidden="true" />
        <span className="flex-1 font-display text-3xl leading-none">
          {left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : <span className="text-brand">GO</span>}
        </span>
        <button type="button" onClick={() => onAdd(15)} className={`min-h-11 rounded-sm px-3 text-sm hover:bg-line-strong ${FOCUS_RING}`}>
          +15 วิ
        </button>
        <button type="button" onClick={onClose} aria-label="ปิดตัวจับเวลา" className={`inline-flex h-11 w-11 items-center justify-center rounded-sm hover:bg-line-strong ${FOCUS_RING}`}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function Confirm({ dialogRef, title, body, confirmLabel, cancelLabel = "ยกเลิก", danger, busy, onConfirm }) {
  return (
    <dialog ref={dialogRef} className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-sm border border-line-strong bg-surface p-5 text-fg backdrop:bg-ink/80">
      <h2 className="text-lg font-bold">{title}</h2>
      {body && <p className="mt-2 text-muted">{body}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" autoFocus onClick={() => dialogRef.current?.close()} disabled={busy} className={BTN_SECONDARY}>
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={danger ? BTN_DANGER : BTN_PRIMARY}
        >
          {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

// กด START ตอนยังมี workout ที่ไม่จบ → พากลับไป workout เดิม (ไม่สร้าง session ซ้ำ)
export default function Logger() {
  const [params] = useSearchParams();
  const active = getActiveWorkout();
  if (!params.get("sessionId") && active) return <Navigate to={workoutUrl(active)} replace state={{ resumed: true }} />;
  // key: เปิดโปรแกรม/วันอื่น = เริ่ม state ใหม่ทั้งหมด
  return <LoggerPage key={`${params.get("programId")}-${params.get("day")}`} />;
}

function LoggerPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const programId = params.get("programId");
  const dayParam = params.get("day");
  const sessionId = params.get("sessionId");

  const [base, setBase] = useState(null); // { program, exercises, eligible } | { error }
  const [session, setSession] = useState(null);
  const [sessionError, setSessionError] = useState("");
  const [previous, setPrevious] = useState({});
  const [suggestions, setSuggestions] = useState({}); // program_exercise_id → คำแนะนำน้ำหนัก
  // ค่าที่จำไว้ตอนย่อ (เฉพาะ session เดียวกัน)
  const remembered = getActiveWorkout()?.sessionId === Number(sessionId) ? getActiveWorkout() : null;
  const [added, setAdded] = useState(remembered?.added ?? []); // ท่าที่เพิ่มเองแต่ยังไม่มี set
  const [skipped, setSkipped] = useState(remembered?.skipped ?? []); // program_exercise_id ที่ข้ามในวันนี้
  const [removing, setRemoving] = useState(null); // { name, sets, item, exerciseId } รอยืนยันลบท่า
  const [sheetOpen, setSheetOpen] = useState(false);
  const [rest, setRest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const discardRef = useRef(null);
  const emptyRef = useRef(null);
  const removeRef = useRef(null);
  // ค่าตอนเปิดหน้า (effect เริ่ม/โหลด session ทำครั้งเดียวต่อโปรแกรม)
  const opened = useRef({ sessionId, params, setParams });

  useEffect(() => {
    if (!programId) return undefined;
    let cancelled = false;
    Promise.all([getProgram(programId), getExercises(), getEligibleExercises().catch(() => null)])
      .then(([program, exercises, eligible]) => !cancelled && setBase({ program, exercises, eligible: eligible ?? exercises }))
      .catch((err) => !cancelled && setBase({ error: err.status === 404 || err.status === 422 ? "ไม่พบโปรแกรมนี้" : err.message }));
    // คำแนะนำเป็นของเสริม: โหลดไม่ได้ก็ฝึกต่อได้ตามปกติ
    getSuggestions(programId)
      .then((list) => !cancelled && setSuggestions(Object.fromEntries(list.map((s) => [s.program_exercise_id, s]))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [programId]);

  // โหลด session เดิม หรือเริ่มใหม่ (ครั้งเดียว)
  useEffect(() => {
    if (!programId) return undefined;
    let cancelled = false;
    const { sessionId: openedId, params: openedParams, setParams: replaceParams } = opened.current;
    const load = openedId ? getSession(openedId) : startOnce(programId);
    load
      .then((detail) => {
        if (cancelled) return;
        setSession(detail);
        if (!openedId) {
          const next = new URLSearchParams(openedParams);
          next.set("sessionId", String(detail.session_id));
          replaceParams(next, { replace: true });
        }
        loadPrevious(detail.session_id).then((map) => !cancelled && setPrevious(map)).catch(() => {});
      })
      .catch((err) => {
        if (cancelled) return;
        const gone = err.status === 404 || err.status === 422;
        if (gone && openedId) clearActiveWorkout(Number(openedId));
        setSessionError(gone ? "ไม่พบ session นี้ — อาจถูกลบไปแล้ว" : `เริ่มฝึกไม่สำเร็จ: ${err.message}`);
      });
    return () => {
      cancelled = true;
    };
    // ผูกกับ programId อย่างเดียว: ใส่ sessionId ใน URL หลังเริ่มเองแล้วไม่ต้องโหลดซ้ำ
  }, [programId]);

  const view = useMemo(() => {
    if (!base?.program || !session) return null;
    const { program, exercises } = base;
    const dayOrders = [...new Set(program.exercises.map((e) => e.day_order))].sort((a, b) => a - b);
    const day = dayParam ? Number(dayParam) : dayOrders[0];
    const items = program.exercises
      .filter((e) => e.day_order === day && !skipped.includes(e.program_exercise_id))
      .sort((a, b) => a.exercise_order - b.exercise_order);
    const labels = programDayLabels(program.program_type, dayOrders.length);
    const exerciseMap = new Map(exercises.map((e) => [e.exercise_id, e]));
    const adhocIds = [...new Set([...session.sets.filter((s) => s.program_exercise_id === null).map((s) => s.exercise_id), ...added])];
    return { day, items, dayLabel: labels?.[dayOrders.indexOf(day)] ?? null, exerciseMap, adhocIds };
  }, [base, session, dayParam, added, skipped]);

  // ยังไม่จบ (end_time = null) → จำไว้ให้แถบลอยทุกหน้า กดกลับมา log ต่อได้
  const title = view ? `DAY ${String(view.day).padStart(2, "0")}${view.dayLabel ? ` · ${view.dayLabel}` : ""}` : null;
  useEffect(() => {
    if (!session || !title || session.end_time) return;
    saveActiveWorkout({
      sessionId: session.session_id,
      programId: Number(programId),
      day: view.day,
      title,
      startTime: session.start_time,
      skipped,
      added,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- บันทึกเมื่อ session/ชื่อ/ท่าที่ข้าม/เพิ่ม เปลี่ยน
  }, [session?.session_id, session?.end_time, title, skipped, added]);

  async function reload() {
    setSession(await getSession(session.session_id));
  }

  async function finish() {
    if (session.sets.length === 0) return emptyRef.current?.showModal();
    setBusy(true);
    setActionError("");
    try {
      await patchSession(session.session_id, { end_time: localDateTime() });
      clearActiveWorkout(session.session_id);
      navigate(`/history/${session.session_id}`, { replace: true });
    } catch (err) {
      setActionError(err.message);
      setBusy(false);
    }
  }

  async function discard() {
    setBusy(true);
    try {
      await deleteSession(session.session_id); // ลบถาวรหลังยืนยัน
      clearActiveWorkout(session.session_id);
      navigate(`/programs/${programId}`, { replace: true });
    } catch (err) {
      setActionError(err.message);
      setBusy(false);
      discardRef.current?.close();
      emptyRef.current?.close();
    }
  }

  // ไม่มี set = เอาออกทันที · มี set = ถามก่อน แล้วลบ set ของท่านั้น
  function askRemove(card) {
    if (card.sets.length === 0) return dropCard(card);
    setRemoving(card);
    removeRef.current?.showModal();
  }

  function dropCard({ item, exerciseId }) {
    if (item) setSkipped((prev) => [...prev, item.program_exercise_id]);
    else setAdded((prev) => prev.filter((id) => id !== exerciseId));
  }

  async function confirmRemove() {
    setBusy(true);
    setActionError("");
    try {
      for (const s of removing.sets) await deleteSet(session.session_id, s.set_log_id); // 204
      dropCard(removing);
      await reload();
      removeRef.current?.close();
    } catch (err) {
      setActionError(`ลบท่าไม่สำเร็จ: ${err.message}`);
      removeRef.current?.close();
      await reload().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  if (!programId) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-6 py-10">
        <p className="text-muted">เลือกวันที่จะฝึกจากหน้าโปรแกรม</p>
        <Link to="/programs" className={`${BTN_PRIMARY} w-full`}>
          ไปหน้าโปรแกรม
        </Link>
      </main>
    );
  }
  const loadError = base?.error || sessionError;
  if (loadError) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-6 py-10">
        <ErrorBox>{loadError}</ErrorBox>
        {/* โปรแกรมถูกลบระหว่างฝึก: session ยังอยู่ → จบ/ทิ้งได้จากแถบลอยที่หน้าหลัก */}
        {base?.error && session && !session.end_time && (
          <p className="text-sm text-muted">workout นี้ยังไม่จบ — กด ✕ ที่แถบด้านล่างของหน้าหลักเพื่อจบหรือทิ้ง</p>
        )}
        <Link to={base?.error ? "/" : `/programs/${programId}`} className={`${BTN_SECONDARY} w-full`}>
          {base?.error ? "กลับหน้าหลัก" : "กลับไปตารางฝึก"}
        </Link>
      </main>
    );
  }
  if (!view) {
    return (
      <main className="mx-auto max-w-md px-6 py-10">
        <Spinner text="กำลังเริ่มฝึก..." />
      </main>
    );
  }

  const { day, items, dayLabel, exerciseMap, adhocIds } = view;
  const sets = session.sets;
  const totalTarget = items.reduce((sum, i) => sum + i.target_sets, 0);
  const volume = sessionVolume(sets);
  const shared = {
    sessionId: session.session_id,
    onSession: setSession,
    onReload: reload,
    onRest: (seconds) => seconds && setRest({ endsAt: Date.now() + seconds * 1000, total: seconds }),
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col px-3 pb-6">
      <header className="sticky top-0 z-10 -mx-3 border-b border-line bg-ink/95 px-3 pt-2 pb-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <Link to="/" aria-label="ย่อหน้าฝึก กลับหน้าหลัก (workout ยังไม่จบ กดแถบด้านล่างเพื่อกลับมา)" className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface ${FOCUS_RING}`}>
            <ChevronDown className="h-5 w-5" aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-display text-2xl">
              DAY {String(day).padStart(2, "0")}
              {dayLabel && <span className="ml-2 font-sans text-base font-medium text-muted">{dayLabel}</span>}
            </p>
            <p className="text-sm text-brand">
              {/* จบแล้ว (เช่นกด "ฝึกต่อ" จากประวัติ) = ระยะเวลาคงที่ ไม่เดินต่อ */}
              {session.end_time ? `${durationMinutes(session.start_time, session.end_time) ?? "-"} นาที` : <Elapsed start={session.start_time} />}
            </p>
          </div>
          <button type="button" onClick={finish} disabled={busy} className={`min-h-11 rounded-full bg-brand px-5 font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-50 ${FOCUS_RING}`}>
            เสร็จ
          </button>
        </div>
        <p className="mt-1 px-1 text-xs text-muted">
          <b className="text-fg">{sets.length}</b>/{totalTarget} set · <b className="text-fg">{volume.text}</b> kg · <b className="text-fg">{items.length + adhocIds.length}</b> ท่า
        </p>
      </header>

      {location.state?.resumed && (
        <p role="status" className="mt-3 rounded-sm bg-surface px-3 py-2 text-sm text-muted">
          ยังมี workout นี้ที่ยังไม่จบ — กด <b className="text-fg">เสร็จ</b> หรือ <b className="text-fg">ทิ้ง</b> ก่อนเริ่มวันอื่น
        </p>
      )}
      <ErrorBox>{actionError}</ErrorBox>

      <ol className="mt-3 space-y-3">
        {items.map((item) => (
          <ExerciseCard
            key={item.program_exercise_id}
            item={item}
            exerciseId={item.exercise_id}
            exercise={exerciseMap.get(item.exercise_id)}
            sets={sets.filter((s) => s.program_exercise_id === item.program_exercise_id)}
            previousSets={previous[item.exercise_id] ?? []}
            suggestion={suggestions[item.program_exercise_id] ?? null}
            {...shared}
            onRemove={askRemove}
          />
        ))}
        {adhocIds.map((id) => (
          <ExerciseCard
            key={`adhoc-${id}`}
            item={null}
            exerciseId={id}
            exercise={exerciseMap.get(id)}
            sets={sets.filter((s) => s.program_exercise_id === null && s.exercise_id === id)}
            previousSets={previous[id] ?? []}
            {...shared}
            onRemove={askRemove}
          />
        ))}
      </ol>
      <p className="mt-3 text-center text-xs text-muted">ปัด set ไปทางซ้ายเพื่อลบ · แตะ set ที่บันทึกแล้วเพื่อแก้</p>

      {skipped.length > 0 && (
        <button type="button" onClick={() => setSkipped([])} className={`mt-3 min-h-11 w-full rounded-sm text-sm text-muted hover:text-fg ${FOCUS_RING}`}>
          ข้ามไป {skipped.length} ท่า · แสดงอีกครั้ง
        </button>
      )}
      <button type="button" onClick={() => setSheetOpen(true)} className={`${BTN_SECONDARY} mt-4 min-h-14 w-full`}>
        <Plus className="h-5 w-5" aria-hidden="true" />
        เพิ่มท่า
      </button>
      <button type="button" onClick={() => discardRef.current?.showModal()} className={`mt-6 inline-flex min-h-11 items-center justify-center gap-1.5 self-center px-4 text-sm text-danger ${FOCUS_RING}`}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        ทิ้งการฝึกนี้
      </button>

      <div className="flex-1" />
      {rest && (
        <RestBar
          key={rest.endsAt}
          rest={rest}
          onClose={() => setRest(null)}
          onAdd={(s) => setRest({ endsAt: rest.endsAt + s * 1000, total: rest.total + s })}
        />
      )}

      <AddExerciseSheet
        open={sheetOpen}
        exercises={base.eligible}
        excludeIds={[...items.map((i) => i.exercise_id), ...adhocIds]}
        onClose={() => setSheetOpen(false)}
        onAdd={(ids) => setAdded((prev) => [...prev, ...ids])}
      />
      <Confirm dialogRef={discardRef} title="ทิ้งการฝึกนี้?" body={`ลบ ${sets.length} set ถาวร กู้คืนไม่ได้`} confirmLabel="ทิ้ง" danger busy={busy} onConfirm={discard} />
      <Confirm
        dialogRef={removeRef}
        title={`เอา ${removing?.name ?? "ท่านี้"} ออก?`}
        body={`ลบ ${removing?.sets.length ?? 0} set ของท่านี้ในการฝึกครั้งนี้ (โปรแกรมไม่เปลี่ยน)`}
        confirmLabel="เอาออก"
        danger
        busy={busy}
        onConfirm={confirmRemove}
      />
      <Confirm dialogRef={emptyRef} title="ยังไม่ได้บันทึก set" body="ทิ้งการฝึกนี้ หรือฝึกต่อ?" confirmLabel="ทิ้ง" cancelLabel="ฝึกต่อ" danger busy={busy} onConfirm={discard} />
    </main>
  );
}

