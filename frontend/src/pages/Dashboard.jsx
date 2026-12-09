import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { api } from "../api/client";
import { getProfile } from "../api/profile";
import { getProgram, getPrograms } from "../api/programs";
import { getExercises } from "../api/equipment";
import { programDayLabels } from "../lib/dayTypes";
import { formatDate, localDate } from "../lib/format";
import { focusLabel, LEVEL_LABELS, LOCATION_LABELS, muscleLabel } from "../lib/labels";

// GET /sessions — ไฟล์ api/sessions.js เป็นของคนที่ 3 จึงเรียกผ่าน api() ตรง ๆ
const getSessions = () => api("/sessions");

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";
const PREVIEW_COUNT = 3; // จำนวนท่าที่โชว์บนหน้าหลัก ที่เหลือสรุปเป็น "+N"

// ผลของแต่ละส่วนโหลดแยกกัน ส่วนไหนพังไม่ทำให้ส่วนอื่นหาย
const settle = (promise) =>
  promise.then(
    (data) => ({ data, error: null }),
    (err) => ({ data: null, error: err }),
  );

// วันจันทร์–อาทิตย์ของสัปดาห์นี้ (วันที่ท้องถิ่น "YYYY-MM-DD")
function thisWeekRange(today = new Date()) {
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return [localDate(monday), localDate(sunday)];
}

function SectionError({ message }) {
  return (
    <p role="alert" className="border border-danger/40 bg-danger-bg p-3 text-sm text-danger">
      โหลดไม่สำเร็จ: {message}
    </p>
  );
}

function StartLink({ to, label }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={`flex min-h-16 items-center justify-between bg-brand px-6 text-on-brand transition-colors duration-150 hover:bg-brand-hover ${FOCUS_RING}`}
    >
      <span className="font-display text-3xl tracking-wider">START</span>
      <ArrowRight className="h-7 w-7" strokeWidth={2.6} aria-hidden="true" />
    </Link>
  );
}

// แถบเป้าหมายสัปดาห์: ตัวเลข + ข้อความ ไม่ใช้สีอย่างเดียว
function WeekGoal({ done, goal }) {
  // เสร็จแล้ว = ขาว, ครั้งถัดไป = เขียวเรืองแสง, ที่เหลือ = เทา
  const segments = Array.from({ length: goal }, (_, i) => (i < done ? "done" : i === done ? "next" : "todo"));
  const SEGMENT_CLASS = {
    done: "bg-done",
    next: "bg-brand shadow-[0_0_14px_var(--color-brand)]",
    todo: "bg-line-strong",
  };
  return (
    <section aria-label="เป้าหมายสัปดาห์นี้" className="space-y-2.5 bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">เป้าหมายสัปดาห์นี้</span>
        <span className="font-display text-3xl leading-none">
          {done}
          <span className="text-subtle">/{goal} วัน</span>
        </span>
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${goal}, minmax(0, 1fr))` }}>
        {segments.map((kind, i) => (
          <div key={i} className={`h-1.5 ${SEGMENT_CLASS[kind]}`} />
        ))}
      </div>
      <p className="text-xs text-muted">
        {done >= goal ? "ครบเป้าหมายสัปดาห์นี้แล้ว" : `อีก ${goal - done} วันจะครบเป้า`}
      </p>
    </section>
  );
}

export default function Dashboard() {
  const [state, setState] = useState(null); // แต่ละส่วน = { data, error }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [profile, programs, sessions, exercises] = await Promise.all([
        settle(
          getProfile().catch((err) => {
            if (err.status === 404) return null; // ยังไม่มี profile
            throw err;
          }),
        ),
        settle(getPrograms()),
        settle(getSessions()),
        settle(getExercises()),
      ]);
      // โปรแกรมปัจจุบัน = ตัวแรกที่ ACTIVE (รายการเรียงใหม่สุดก่อน) → โหลดท่าของมัน
      const current = programs.data?.find((p) => p.status?.toUpperCase() === "ACTIVE") ?? null;
      const detail = current ? await settle(getProgram(current.program_id)) : { data: null, error: null };
      if (!cancelled) setState({ profile, programs, sessions, exercises, current, detail });
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const view = useMemo(() => {
    if (!state) return null;
    const { profile, sessions, exercises, current, detail } = state;
    const [weekStart, weekEnd] = thisWeekRange();
    const weekSessions = (sessions.data ?? []).filter(
      (s) => s.session_date >= weekStart && s.session_date <= weekEnd,
    );

    let next = null;
    if (current && detail.data) {
      const dayOrders = [...new Set(detail.data.exercises.map((e) => e.day_order))].sort((a, b) => a - b);
      if (dayOrders.length > 0) {
        // วันถัดไป = นับจำนวนครั้งที่ฝึกโปรแกรมนี้ในสัปดาห์นี้ แล้วไปวันต่อจากนั้น
        const doneHere = weekSessions.filter((s) => s.program_id === current.program_id).length;
        const dayOrder = dayOrders[doneHere % dayOrders.length];
        const typeParts = current.program_type?.split("/") ?? [];
        const thaiLabels = programDayLabels(current.program_type, dayOrders.length);
        const index = dayOrders.indexOf(dayOrder);
        const exerciseMap = new Map((exercises.data ?? []).map((e) => [e.exercise_id, e]));
        const items = detail.data.exercises
          .filter((e) => e.day_order === dayOrder)
          .sort((a, b) => a.exercise_order - b.exercise_order)
          .map((item) => ({ ...item, exercise: exerciseMap.get(item.exercise_id) }));
        const muscles = [...new Set(items.map((i) => muscleLabel(i.exercise?.muscle_group)).filter(Boolean))];
        next = {
          dayOrder,
          dayCount: dayOrders.length,
          title: thaiLabels ? typeParts[index].trim().toUpperCase() : `DAY ${dayOrder}`,
          thaiLabel: thaiLabels?.[index] ?? null,
          muscles,
          items,
          totalSets: items.reduce((sum, i) => sum + i.target_sets, 0),
        };
      }
    }

    const goal = profile.data ? Math.min(profile.data.days_per_week, 7) : null;
    return { next, weekDone: weekSessions.length, goal, lastSession: sessions.data?.[0] ?? null };
  }, [state]);

  if (!state) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }

  const { profile, programs, sessions, current, detail } = state;

  // ยังไม่มี profile → ชวนเริ่มต้นใช้งานก่อน
  if (!profile.error && profile.data === null) {
    return (
      <div className="space-y-6">
        <section className="space-y-3">
          <p className="text-sm font-medium text-brand">ยินดีต้อนรับ</p>
          <h1 className="font-display text-7xl leading-[0.9] origin-bottom-left -skew-x-[8deg]">
            LET&apos;S GO<span className="text-brand">.</span>
          </h1>
          <p className="text-muted">ตอบ 3 ขั้นสั้น ๆ เรื่องระดับ เป้าหมาย เวลา และอุปกรณ์ แล้วระบบจะจัดตารางฝึกให้</p>
        </section>
        <StartLink to="/onboarding" label="เริ่มตั้งค่า" />
      </div>
    );
  }

  const { next, weekDone, goal, lastSession } = view;
  const p = profile.data;

  return (
    <div className="space-y-6">
      {programs.error || detail.error ? (
        <SectionError message={(programs.error ?? detail.error).message} />
      ) : next ? (
        <>
          <section className="relative space-y-1">
            {/* เลขวันใหญ่จาง ๆ ด้านหลัง เหมือนเบอร์เสื้อ */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-6 right-0 select-none font-display text-[13rem] leading-none tracking-tighter text-surface"
            >
              {String(next.dayOrder).padStart(2, "0")}
            </span>
            <p className="relative text-sm tracking-widest text-subtle">
              วันถัดไป · วันที่ {next.dayOrder}/{next.dayCount}
            </p>
            <h1 className="relative font-display text-8xl leading-[0.9] origin-bottom-left -skew-x-[8deg] sm:text-9xl">
              {next.title}
              <span className="text-brand">.</span>
            </h1>
            <p className="relative text-lg font-medium">
              {next.thaiLabel && <span>{next.thaiLabel} — </span>}
              {next.muscles.join(" · ")}
            </p>
            <p className="relative text-sm text-muted">{current.program_name}</p>
          </section>

          {goal && <WeekGoal done={Math.min(weekDone, goal)} goal={goal} />}

          <section aria-label="ท่าวันถัดไป">
            <div className="flex items-baseline justify-between pb-2">
              <span className="text-sm font-medium">
                {next.items.length} ท่า · {next.totalSets} เซ็ต
              </span>
              <Link to={`/programs/${current.program_id}`} className={`flex min-h-11 items-center text-sm text-brand hover:text-brand-hover ${FOCUS_RING}`}>
                ดูตารางทั้งหมด
              </Link>
            </div>
            <ol className="border-b border-line">
              {next.items.slice(0, PREVIEW_COUNT).map((item) => (
                <li key={item.program_exercise_id} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-3 border-t border-line py-2.5">
                  <span className="font-display text-lg text-subtle">
                    {String(item.exercise_order).padStart(2, "0")}
                  </span>
                  <span>{item.exercise?.exercise_name ?? `ท่า #${item.exercise_id}`}</span>
                  <span className="font-display text-xl">
                    {item.target_sets}×{item.rep_min}–{item.rep_max}
                  </span>
                </li>
              ))}
              {next.items.length > PREVIEW_COUNT && (
                <li className="border-t border-line py-2.5 text-sm text-muted">
                  + อีก {next.items.length - PREVIEW_COUNT} ท่า
                </li>
              )}
            </ol>
          </section>

          <StartLink
            to={`/logger?programId=${current.program_id}&day=${next.dayOrder}`}
            label={`เริ่มฝึกวันที่ ${next.dayOrder}`}
          />
        </>
      ) : (
        <section className="space-y-4">
          <h1 className="font-display text-7xl leading-[0.9] origin-bottom-left -skew-x-[8deg]">
            NO PLAN<span className="text-brand">.</span>
          </h1>
          <p className="text-muted">ยังไม่มีโปรแกรมที่ใช้อยู่ ให้ระบบจัดตารางให้ได้เลย</p>
          <StartLink to="/programs/new" label="สร้างโปรแกรมใหม่" />
        </section>
      )}

      <section className="space-y-1.5 border-t border-line pt-4">
        <p className="text-xs font-medium text-subtle">ฝึกล่าสุด</p>
        {sessions.error ? (
          <SectionError message={sessions.error.message} />
        ) : lastSession ? (
          <p className="flex flex-wrap items-center gap-x-3">
            <span className="font-medium">{formatDate(lastSession.session_date)}</span>
            <Link to={`/history/${lastSession.session_id}`} className={`inline-flex min-h-11 items-center text-sm text-brand hover:text-brand-hover ${FOCUS_RING}`}>
              ดูรายละเอียด
            </Link>
          </p>
        ) : (
          <p className="text-sm text-muted">ยังไม่มีการฝึก — กด START เพื่อบันทึกครั้งแรก</p>
        )}
      </section>

      <section className="space-y-1.5 border-t border-line pt-4">
        <p className="text-xs font-medium text-subtle">ข้อมูลของฉัน</p>
        {profile.error ? (
          <SectionError message={profile.error.message} />
        ) : (
          <p className="flex flex-wrap items-center gap-x-3">
            <span>
              {LEVEL_LABELS[p.fitness_level] ?? p.fitness_level} · {focusLabel(p.primary_goal)} ·{" "}
              {p.days_per_week} วัน × {p.minutes_per_session} นาที ·{" "}
              {LOCATION_LABELS[p.workout_location] ?? p.workout_location}
            </span>
            <Link to="/onboarding" className={`inline-flex min-h-11 items-center text-sm text-brand hover:text-brand-hover ${FOCUS_RING}`}>
              แก้ไข
            </Link>
          </p>
        )}
      </section>
    </div>
  );
}
