// แถบลอยเหนือเมนูล่าง ตอนมี workout ที่ยังไม่จบ: กดแถบ = กลับไป log ต่อ · ✕ = จบ/ทิ้ง
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LoaderCircle, X } from "lucide-react";
import { deleteSession, getSession as getWorkoutSession, patchSession } from "../api/sessions";
import { clearActiveWorkout, useActiveWorkout, workoutUrl } from "../lib/activeWorkout";
import { localDateTime } from "../lib/format";
import { parseLocalDateTime } from "../lib/workoutLog";
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING } from "../lib/ui";

// เวลาที่ฝึกไปแล้ว นับจาก start_time (เดินทุกวินาที) — ใช้ทั้งแถบนี้และหน้า Logger
export function Elapsed({ start }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const begin = parseLocalDateTime(start);
  if (!begin) return null;
  const sec = Math.max(0, Math.floor((now - begin.getTime()) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return (
    <span className="tabular-nums" aria-label="เวลาที่ฝึก">
      {h > 0 ? `${h}:${String(m).padStart(2, "0")}` : m}:{String(s).padStart(2, "0")}
    </span>
  );
}

export default function ActiveWorkoutBar() {
  const workout = useActiveWorkout();
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // ตรวจกับ DB ครั้งเดียวต่อ session: ถูกจบ/ลบจากที่อื่นแล้ว → เอาแถบออก
  const sessionId = workout?.sessionId;
  useEffect(() => {
    if (!sessionId) return;
    getWorkoutSession(sessionId)
      .then((detail) => detail.end_time && clearActiveWorkout(sessionId))
      .catch((err) => (err.status === 404 || err.status === 422) && clearActiveWorkout(sessionId));
  }, [sessionId]);

  if (!workout) return null;

  async function end(action) {
    setBusy(true);
    setError("");
    try {
      const detail = await getWorkoutSession(workout.sessionId);
      // ยังไม่มี set เลย = ไม่มีอะไรให้เก็บ → ทิ้งแทนการจบ
      if (action === "discard" || detail.sets.length === 0) {
        await deleteSession(workout.sessionId);
        clearActiveWorkout(workout.sessionId);
        dialogRef.current?.close();
      } else {
        await patchSession(workout.sessionId, { end_time: localDateTime() });
        clearActiveWorkout(workout.sessionId);
        dialogRef.current?.close();
        navigate(`/history/${workout.sessionId}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 px-3">
        <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-full border border-line-strong bg-surface-2/95 py-1.5 pr-1.5 pl-4 shadow-lg backdrop-blur">
          <button
            type="button"
            onClick={() => navigate(workoutUrl(workout))}
            aria-label="กลับไปบันทึก workout ที่กำลังฝึก"
            className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-full text-left ${FOCUS_RING}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-brand" aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-semibold">{workout.title}</span>
              <span className="block text-xs text-muted">กำลังฝึก · แตะเพื่อบันทึกต่อ</span>
            </span>
            <span className="font-display text-2xl leading-none">
              <Elapsed start={workout.startTime} />
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setError("");
              dialogRef.current?.showModal();
            }}
            aria-label="จบหรือทิ้ง workout นี้"
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface hover:bg-line-strong ${FOCUS_RING}`}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <dialog ref={dialogRef} className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-sm border border-line-strong bg-surface p-5 text-fg backdrop:bg-ink/80">
        <h2 className="text-lg font-bold">จบ workout นี้?</h2>
        <p className="mt-2 text-muted">"จบการฝึก" จะบันทึก set ทั้งหมดไว้ในประวัติ · "ทิ้ง" จะลบ set ทั้งหมดถาวร</p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-5 grid gap-2">
          <button type="button" onClick={() => end("finish")} disabled={busy} className={BTN_PRIMARY}>
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
            จบการฝึก
          </button>
          <button type="button" onClick={() => end("discard")} disabled={busy} className={`${BTN_SECONDARY} border-danger text-danger hover:bg-danger-bg`}>
            ทิ้ง workout
          </button>
          <button type="button" autoFocus onClick={() => dialogRef.current?.close()} disabled={busy} className={BTN_SECONDARY}>
            ฝึกต่อ
          </button>
        </div>
      </dialog>
    </>
  );
}
