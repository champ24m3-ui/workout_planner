import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
// หน้า /history/:sessionId — รายละเอียด / แก้ set / ลบ session (คนที่ 3)
import { ArrowLeft, ArrowRight, LoaderCircle, Trash2 } from "lucide-react";
import { getProgram } from "../api/programs";
import { getExercises } from "../api/equipment";
import { deleteSession, getSession } from "../api/sessions";
import { programDayLabels } from "../lib/dayTypes";
import { formatDate } from "../lib/format";
import { muscleLabel } from "../lib/labels";
import { durationMinutes, groupSets, sessionTimeText, sessionVolume } from "../lib/workoutLog";
import SetLogList from "../components/SetLogList";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";
const BUTTON = `inline-flex min-h-12 items-center justify-center gap-2 rounded-sm px-4 py-3 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

function BackLink() {
  return (
    <Link
      to="/history"
      className={`inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-fg ${FOCUS_RING}`}
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      ประวัติการฝึก
    </Link>
  );
}

function Stat({ value, unit, label }) {
  return (
    <div className="bg-surface px-3 py-3">
      <p className="font-display text-3xl leading-none">
        {value}
        {unit && <span className="ml-1 text-base text-subtle">{unit}</span>}
      </p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  );
}

// กล่องยืนยันการลบทั้ง session (native <dialog>: กด Esc = ยกเลิก)
function DeleteDialog({ dialogRef, session, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setDeleting(true);
    setError("");
    try {
      await deleteSession(session.session_id); // 204 ไม่มี body
      dialogRef.current?.close();
      onDeleted();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-title"
      aria-describedby="delete-desc"
      onClose={() => setError("")}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-sm border border-line-strong bg-surface p-5 text-fg backdrop:bg-ink/80"
    >
      <h2 id="delete-title" className="text-lg font-bold">
        ลบการฝึกวันที่ {formatDate(session.session_date)}?
      </h2>
      <p id="delete-desc" className="mt-2 text-sm text-muted">
        จะลบ session นี้และ set ทั้งหมด <b className="text-fg">{session.sets.length} set</b>{" "}
        <span className="text-danger">ลบถาวร กู้คืนไม่ได้</span> (โปรแกรมและการฝึกครั้งอื่นไม่ถูกลบ)
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          ลบไม่สำเร็จ: {error}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <button
          type="button"
          autoFocus
          onClick={() => dialogRef.current?.close()}
          disabled={deleting}
          className={`${BUTTON} flex-1 border border-line-strong bg-surface-2 text-fg hover:bg-line-strong`}
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={deleting}
          className={`${BUTTON} flex-1 border border-danger bg-danger-bg text-danger hover:bg-danger hover:text-on-brand`}
        >
          {deleting ? (
            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="h-5 w-5" aria-hidden="true" />
          )}
          ลบถาวร
        </button>
      </div>
    </dialog>
  );
}

// key = sessionId → เปลี่ยน session แล้ว state เริ่มใหม่ทั้งหมด
export default function SessionDetail() {
  const { sessionId } = useParams();
  return <SessionDetailView key={sessionId} sessionId={sessionId} />;
}

function SessionDetailView({ sessionId }) {
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  const [data, setData] = useState(null); // { exercises, program }
  const [session, setSession] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [detail, exercises] = await Promise.all([getSession(sessionId), getExercises()]);
        // โปรแกรมใช้แสดงชื่อและหาวันสำหรับปุ่ม "ฝึกต่อ" — ถ้าโหลดไม่ได้ก็ยังแสดงประวัติได้
        const program = detail.program_id ? await getProgram(detail.program_id).catch(() => null) : null;
        if (cancelled) return;
        setSession(detail);
        setData({ exercises, program });
      } catch (err) {
        if (cancelled) return;
        if (err.status === 404 || err.status === 422) setNotFound(true);
        else setError(err.message);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const view = useMemo(() => {
    if (!data || !session) return null;
    const { exercises, program } = data;
    const exerciseMap = new Map(exercises.map((e) => [e.exercise_id, e]));
    const peMap = new Map((program?.exercises ?? []).map((pe) => [pe.program_exercise_id, pe]));
    const groups = groupSets(session.sets).map((group) => {
      const pe = peMap.get(group.programExerciseId);
      return { ...group, exercise: exerciseMap.get(group.exerciseId), pe };
    });
    // วันของโปรแกรม = day_order ของท่าแรกที่เป็นท่าตามโปรแกรม
    const firstPlanned = groups.find((g) => g.pe);
    const day = firstPlanned?.pe.day_order ?? null;
    let dayLabel = null;
    if (program && day !== null) {
      const dayOrders = [...new Set(program.exercises.map((e) => e.day_order))].sort((a, b) => a - b);
      dayLabel = programDayLabels(program.program_type, dayOrders.length)?.[dayOrders.indexOf(day)] ?? null;
    }
    return { program, groups, day, dayLabel, volume: sessionVolume(session.sets) };
  }, [data, session]);

  async function reload() {
    try {
      setSession(await getSession(sessionId));
    } catch (err) {
      setError(err.message);
    }
  }

  if (notFound) {
    return (
      <div className="space-y-4">
        <BackLink />
        <h1 className="font-display text-6xl leading-none">NOT FOUND</h1>
        <p className="text-muted">ไม่พบการฝึกนี้ — อาจถูกลบไปแล้ว</p>
      </div>
    );
  }
  if (error && !session) {
    return (
      <div className="space-y-4">
        <BackLink />
        <div role="alert" className="border border-danger/40 bg-danger-bg p-4 text-danger">
          โหลดข้อมูลไม่สำเร็จ: {error}
        </div>
      </div>
    );
  }
  if (!view) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }

  const { program, groups, day, dayLabel, volume } = view;
  const minutes = durationMinutes(session.start_time, session.end_time);
  const programName =
    session.program_id === null ? "ฝึกแบบไม่ผูกโปรแกรม" : program?.program_name ?? `โปรแกรม #${session.program_id}`;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink />
        <h1>
          <span className="block font-display text-6xl leading-[0.9]">
            WORKOUT<span className="text-brand">.</span>
          </span>
          <span className="mt-1 block text-lg font-bold">ฝึกวันที่ {formatDate(session.session_date)}</span>
        </h1>
        <p className="text-sm text-muted">
          {programName}
          {day !== null && ` · วันที่ ${day}`}
          {dayLabel && ` (${dayLabel})`}
        </p>
        <p className="text-sm text-muted">{sessionTimeText(session)}</p>
      </div>

      {error && (
        <div role="alert" className="border border-danger/40 bg-danger-bg p-3 text-sm text-danger">
          {error}
        </div>
      )}

      <section aria-label="สรุป" className="space-y-1.5">
        <div className="grid grid-cols-3 gap-1">
          <Stat value={session.sets.length} label="set ทั้งหมด" />
          <Stat value={volume.counted > 0 ? volume.text : "-"} unit={volume.counted > 0 ? "KG" : null} label="volume รวม" />
          <Stat value={minutes ?? "-"} unit={minutes !== null ? "MIN" : null} label="ระยะเวลา" />
        </div>
        <p className="text-xs text-subtle">
          volume = Σ(น้ำหนัก × reps) เฉพาะ set ที่ใส่น้ำหนัก — ไม่รวมท่า bodyweight หรือ set ที่ไม่ใส่น้ำหนัก
        </p>
      </section>

      {groups.length === 0 ? (
        <p className="border border-dashed border-line-strong p-6 text-center text-muted">session นี้ยังไม่มี set</p>
      ) : (
        <ol className="space-y-3">
          {groups.map((group, index) => (
            <li key={group.key} className="space-y-2 bg-surface p-4">
              <div>
                <p className="text-xs text-subtle">
                  {String(index + 1).padStart(2, "0")}
                  {group.exercise?.muscle_group && ` · ${muscleLabel(group.exercise.muscle_group)}`}
                  {group.programExerciseId === null && " · ท่านอกโปรแกรม"}
                </p>
                <h2 className="text-lg font-medium leading-snug">
                  {group.exercise?.exercise_name ?? `ท่า #${group.exerciseId}`}
                </h2>
              </div>
              <SetLogList
                sessionId={session.session_id}
                sets={group.sets}
                onUpdated={setSession}
                onDeleted={reload}
              />
            </li>
          ))}
        </ol>
      )}

      <div className="space-y-2 border-t border-line pt-4">
        {program && day !== null && (
          <Link
            to={`/logger?programId=${program.program_id}&day=${day}&sessionId=${session.session_id}`}
            className={`${BUTTON} w-full bg-brand text-on-brand hover:bg-brand-hover`}
          >
            ฝึกต่อ / เพิ่ม set
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        )}
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          className={`${BUTTON} w-full border border-danger/60 bg-ink text-danger hover:bg-danger-bg`}
        >
          <Trash2 className="h-5 w-5" aria-hidden="true" />
          ลบ session นี้
        </button>
      </div>

      <DeleteDialog
        dialogRef={dialogRef}
        session={session}
        onDeleted={() => navigate("/history", { replace: true })}
      />
    </div>
  );
}
