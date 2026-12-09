import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, Info, LoaderCircle, Play, SearchX, Target } from "lucide-react";
import { getProgram } from "../api/programs";
import { getExercises } from "../api/equipment";
import { programDayLabels } from "../lib/dayTypes";
import { formatRest, toNumber } from "../lib/format";
import { focusLabel, muscleLabel } from "../lib/labels";
import ProgramStatusBadge from "../components/ProgramStatusBadge";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";

function BackLink() {
  return (
    <Link
      to="/programs"
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-indigo-700 hover:underline ${FOCUS_RING}`}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      โปรแกรมทั้งหมด
    </Link>
  );
}

// น้ำหนักเป้าหมาย: null = ยังไม่เคยฝึก (ห้ามแสดงเป็น 0)
function targetWeightText(value) {
  const weight = toNumber(value);
  return weight === null ? "ครั้งแรก — เลือกน้ำหนักเอง" : `${weight} kg`;
}

function ExerciseRow({ item, exercise }) {
  const muscle = muscleLabel(exercise?.muscle_group);
  const rpe = toNumber(item.target_rpe);
  return (
    <li className="flex gap-3 px-4 py-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
        {item.exercise_order}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-slate-900">
          {exercise?.exercise_name ?? `ท่า #${item.exercise_id}`}
          {muscle && <span className="ml-1.5 text-sm font-normal text-slate-500">· {muscle}</span>}
        </p>
        <p className="text-sm text-slate-700">
          {item.target_sets} เซ็ต × {item.rep_min}–{item.rep_max} ครั้ง
          {rpe !== null && <span> · RPE {rpe}</span>}
          <span> · พัก {formatRest(item.target_rest_seconds)}</span>
        </p>
        <p className="text-sm text-slate-500">น้ำหนัก: {targetWeightText(item.target_weight)}</p>
      </div>
    </li>
  );
}

export default function ProgramView() {
  const { programId } = useParams();
  const navigate = useNavigate();
  const [program, setProgram] = useState(null);
  const [exercises, setExercises] = useState([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setProgram(null);
    setNotFound(false);
    setError("");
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
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <SearchX className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-semibold text-slate-800">ไม่พบโปรแกรม</p>
          <p className="mt-1 text-sm text-slate-600">โปรแกรมนี้อาจไม่มีอยู่ ลองเลือกจากรายการโปรแกรม</p>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          โหลดโปรแกรมไม่สำเร็จ: {error}
        </div>
      </div>
    );
  }
  if (!program) {
    return (
      <p role="status" className="flex items-center gap-2 text-slate-600">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }

  // ชื่อวันจาก program_type ("Lower/Upper/Lower") ถ้าจำนวนตรงกับจำนวนวัน ไม่ตรงก็แสดงแค่ "วันที่ N"
  const dayLabels = programDayLabels(program.program_type, days.length);
  const focus = focusLabel(program.focus_area);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <BackLink />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{program.program_name}</h1>
          <ProgramStatusBadge status={program.status} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
          {focus && (
            <span className="inline-flex items-center gap-1.5">
              <Target className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {focus}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-slate-400" aria-hidden="true" />
            {days.length} วัน/สัปดาห์
          </span>
        </div>
      </div>

      <p className="flex gap-2 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <span>
          แก้ตารางที่บันทึกแล้วไม่ได้ — ถ้าต้องการเปลี่ยนให้{" "}
          <Link to="/programs/new" className="font-medium text-indigo-700 underline underline-offset-2">
            สร้างโปรแกรมใหม่
          </Link>
        </span>
      </p>

      {days.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-600">
          โปรแกรมนี้ยังไม่มีท่าฝึก
        </p>
      ) : (
        days.map(({ dayOrder, items }, index) => (
          <section
            key={dayOrder}
            aria-labelledby={`day-${dayOrder}`}
            className="rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
              <h2 id={`day-${dayOrder}`} className="font-bold">
                วันที่ {dayOrder}
                {dayLabels && <span className="font-normal text-slate-500"> · {dayLabels[index]}</span>}
                <span className="ml-2 text-sm font-normal text-slate-500">({items.length} ท่า)</span>
              </h2>
              <button
                type="button"
                onClick={() => navigate(`/logger?programId=${program.program_id}&day=${dayOrder}`)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-indigo-700 ${FOCUS_RING}`}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                เริ่มฝึกวันนี้
              </button>
            </div>
            <ol className="divide-y divide-slate-100">
              {items.map((item) => (
                <ExerciseRow key={item.program_exercise_id} item={item} exercise={exerciseMap.get(item.exercise_id)} />
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}
