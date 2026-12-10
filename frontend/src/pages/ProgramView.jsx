import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import { getProgram } from "../api/programs";
import { getExercises } from "../api/equipment";
import { programDayLabels } from "../lib/dayTypes";
import { formatRest, toNumber } from "../lib/format";
import { focusLabel, muscleLabel } from "../lib/labels";
import ProgramStatusBadge from "../components/ProgramStatusBadge";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

function BackLink() {
  return (
    <Link
      to="/programs"
      className={`inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-fg ${FOCUS_RING}`}
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      โปรแกรมของฉัน
    </Link>
  );
}

function ExerciseCard({ item, exercise }) {
  const muscle = muscleLabel(exercise?.muscle_group);
  const rpe = toNumber(item.target_rpe);
  // น้ำหนักเป้าหมาย: null = ยังไม่เคยฝึก (ห้ามแสดงเป็น 0)
  const weight = toNumber(item.target_weight);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 bg-surface px-4 py-3.5">
      <h3 className="font-medium">{exercise?.exercise_name ?? `ท่า #${item.exercise_id}`}</h3>
      <span className="row-span-2 font-display text-3xl leading-none">
        {item.target_sets}×{item.rep_min}–{item.rep_max}
      </span>
      <p className="text-sm text-muted">
        {[muscle, rpe !== null ? `RPE ${rpe}` : null, `พัก ${formatRest(item.target_rest_seconds)}`]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className={`col-span-2 mt-1 text-sm ${weight === null ? "text-brand-soft" : "text-fg"}`}>
        {weight === null ? (
          "ครั้งแรก — เลือกน้ำหนักเอง"
        ) : (
          <>
            เป้าหมาย <b className="font-display text-lg font-normal">{weight} KG</b>
          </>
        )}
      </p>
    </li>
  );
}

// key = programId → เปลี่ยนโปรแกรมแล้ว state เริ่มใหม่ทั้งหมด
export default function ProgramView() {
  const { programId } = useParams();
  return <ProgramViewContent key={programId} programId={programId} />;
}

function ProgramViewContent({ programId }) {
  const [program, setProgram] = useState(null);
  const [exercises, setExercises] = useState([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [selectedDay, setSelectedDay] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getProgram(programId), getExercises()])
      .then(([loadedProgram, allExercises]) => {
        if (cancelled) return;
        setProgram(loadedProgram);
        setExercises(allExercises);
      })
      .catch((err) => {
        if (cancelled) return;
        // 404 = ไม่มีโปรแกรมนี้, 422 = id ในลิงก์ไม่ใช่ตัวเลข
        if (err.status === 404 || err.status === 422) setNotFound(true);
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [programId]);

  const exerciseMap = useMemo(
    () => new Map(exercises.map((exercise) => [exercise.exercise_id, exercise])),
    [exercises],
  );

  // จัดกลุ่มตาม day_order แล้วเรียงตาม exercise_order
  const days = useMemo(() => {
    if (!program) return [];
    const map = new Map();
    for (const item of program.exercises) {
      if (!map.has(item.day_order)) map.set(item.day_order, []);
      map.get(item.day_order).push(item);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a - b)
      .map(([dayOrder, items]) => ({
        dayOrder,
        items: items.sort((a, b) => a.exercise_order - b.exercise_order),
      }));
  }, [program]);

  if (notFound) {
    return (
      <div className="space-y-4">
        <BackLink />
        <h1 className="font-display text-6xl leading-none">NOT FOUND</h1>
        <p className="text-muted">ไม่พบโปรแกรม — โปรแกรมนี้อาจไม่มีอยู่ ลองเลือกจากรายการโปรแกรม</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <div role="alert" className="border border-danger/40 bg-danger-bg p-4 text-danger">
          โหลดโปรแกรมไม่สำเร็จ: {error}
        </div>
      </div>
    );
  }
  if (!program) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }

  // ชื่อวันจาก program_type ("Lower/Upper/Lower") ถ้าจำนวนตรงกับจำนวนวัน ไม่ตรงก็แสดงแค่ "วันที่ N"
  const dayLabels = programDayLabels(program.program_type, days.length);
  const focus = focusLabel(program.focus_area);
  const current = days.find((d) => d.dayOrder === selectedDay) ?? days[0];
  const currentIndex = days.indexOf(current);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <BackLink />
        <h1 className="font-display text-5xl leading-[0.95]">{program.program_name}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {focus && <span>{focus} ·</span>}
          <span>{days.length} วัน/สัปดาห์</span>
          <ProgramStatusBadge status={program.status} />
        </p>
      </div>

      {days.length === 0 ? (
        <p className="border border-dashed border-line-strong p-6 text-center text-muted">โปรแกรมนี้ยังไม่มีท่าฝึก</p>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="เลือกวัน"
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${Math.min(days.length, 7)}, minmax(0, 1fr))` }}
          >
            {days.map(({ dayOrder }, index) => {
              const selected = dayOrder === current.dayOrder;
              return (
                <button
                  key={dayOrder}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="day-panel"
                  onClick={() => setSelectedDay(dayOrder)}
                  className={`flex min-h-16 flex-col justify-center px-2.5 text-left transition-colors duration-150 ${FOCUS_RING} ${
                    selected ? "bg-brand text-on-brand" : "bg-surface text-fg hover:bg-surface-2"
                  }`}
                >
                  <span className="font-display text-2xl leading-none">
                    {String(dayOrder).padStart(2, "0")}
                  </span>
                  <span className={`truncate text-xs ${selected ? "font-bold" : "text-muted"}`}>
                    {dayLabels ? dayLabels[index] : `วันที่ ${dayOrder}`}
                  </span>
                </button>
              );
            })}
          </div>

          <section id="day-panel" role="tabpanel" aria-label={`วันที่ ${current.dayOrder}`} className="space-y-2">
            <p className="text-sm font-medium">
              วันที่ {current.dayOrder}
              {dayLabels && ` · ${dayLabels[currentIndex]}`} — {current.items.length} ท่า ·{" "}
              {current.items.reduce((sum, i) => sum + i.target_sets, 0)} เซ็ต
            </p>
            <ol className="space-y-2">
              {current.items.map((item) => (
                <ExerciseCard key={item.program_exercise_id} item={item} exercise={exerciseMap.get(item.exercise_id)} />
              ))}
            </ol>
          </section>

          <Link
            to={`/logger?programId=${program.program_id}&day=${current.dayOrder}`}
            aria-label={`เริ่มฝึกวันที่ ${current.dayOrder}`}
            className={`flex min-h-16 items-center justify-between bg-brand px-6 text-on-brand transition-colors duration-150 hover:bg-brand-hover ${FOCUS_RING}`}
          >
            <span className="font-display text-3xl tracking-wider">START</span>
            <ArrowRight className="h-7 w-7" strokeWidth={2.6} aria-hidden="true" />
          </Link>
        </>
      )}

      <p className="text-xs text-muted">
        แก้ตารางที่บันทึกแล้วไม่ได้ ·{" "}
        <Link to="/programs/new" className={`text-brand underline underline-offset-2 hover:text-brand-hover ${FOCUS_RING}`}>
          สร้างโปรแกรมใหม่
        </Link>
      </p>
    </div>
  );
}
