// ตั้งค่า → ท่าที่ชอบ / ไม่เอา · กดแล้วบันทึกทันที (PUT/DELETE /preferences)
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Ban, Heart } from "lucide-react";
import { getEligibleExercises } from "../api/equipment";
import { clearPreference, getPreferences, setPreference } from "../api/preferences";
import { FOCUS_RING } from "../lib/ui";
import { ErrorBox, Spinner } from "../components/Feedback";
import ExercisePicker from "../components/preferences/ExercisePicker";

export default function ExercisePreferences() {
  const [exercises, setExercises] = useState(null);
  const [prefs, setPrefs] = useState({});
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(null); // { id, type } ที่กำลังบันทึก
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([getEligibleExercises(), getPreferences()])
      .then(([eligible, saved]) => {
        if (cancelled) return;
        // ท่าที่ตั้งไว้แต่เอาอุปกรณ์ออกแล้ว ยังแสดงให้ยกเลิกได้
        const ids = new Set(eligible.map((e) => e.exercise_id));
        setExercises([...eligible.filter((e) => !e.is_stretch), ...saved.filter((p) => !ids.has(p.exercise_id))]);
        setPrefs(Object.fromEntries(saved.map((p) => [p.exercise_id, p.preference_type])));
      })
      .catch((err) => !cancelled && setLoadError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(exercise, type) {
    const id = exercise.exercise_id;
    const next = prefs[id] === type ? null : type;
    setPending({ id, type });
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
      setError(`บันทึก ${exercise.exercise_name} ไม่สำเร็จ: ${err.message}`);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-5">
      <Link to="/settings" className={`-ml-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-fg ${FOCUS_RING}`}>
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        ตั้งค่า
      </Link>
      <h1>
        <span className="block font-display text-6xl leading-[0.9]">EXERCISES</span>
        <span className="mt-1 block text-lg font-bold">ท่าที่ชอบ / ไม่สะดวกเล่น</span>
      </h1>

      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-sm border-l-[3px] border-brand bg-surface p-3">
          <p className="flex items-center gap-1.5 font-semibold text-brand">
            <Heart className="h-4 w-4" fill="currentColor" aria-hidden="true" />
            ชอบ
          </p>
          <p className="mt-1 text-muted">ระบบเลือกก่อนท่าอื่นในส่วนเดียวกัน</p>
        </div>
        <div className="rounded-sm border-l-[3px] border-danger bg-surface p-3">
          <p className="flex items-center gap-1.5 font-semibold text-danger">
            <Ban className="h-4 w-4" aria-hidden="true" />
            ไม่เอา
          </p>
          <p className="mt-1 text-muted">ระบบจะไม่ใส่ท่านี้ในตาราง</p>
        </div>
      </div>
      <p className="text-sm text-subtle">มีผลตอนสร้างตารางครั้งต่อไป ตารางที่บันทึกแล้วไม่เปลี่ยน</p>

      {loadError ? (
        <ErrorBox>{loadError}</ErrorBox>
      ) : !exercises ? (
        <Spinner />
      ) : (
        <>
          <ErrorBox>{error}</ErrorBox>
          {/* top-12 = ใต้แถบบนของแอป */}
          <ExercisePicker exercises={exercises} prefs={prefs} onToggle={toggle} pending={pending} stickyTop="top-12" />
        </>
      )}
    </div>
  );
}
