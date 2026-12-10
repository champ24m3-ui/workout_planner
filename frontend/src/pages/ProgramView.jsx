import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { addProgramExercise, deleteProgram, getProgram, removeProgramExercise } from "../api/programs";
import { getEligibleExercises, getExercises } from "../api/equipment";
import { programDayLabels } from "../lib/dayTypes";
import { formatRest, toNumber } from "../lib/format";
import { focusLabel, muscleLabel } from "../lib/labels";
import ProgramStatusBadge from "../components/ProgramStatusBadge";
import AddExerciseSheet from "../components/logger/AddExerciseSheet";
import ConfirmDialog from "../components/ConfirmDialog";
import { ErrorBox } from "../components/Feedback";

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

function ExerciseCard({ item, exercise, onRemove }) {
  const muscle = muscleLabel(exercise?.muscle_group);
  const rpe = toNumber(item.target_rpe);
  // น้ำหนักเป้าหมาย: null = ยังไม่เคยฝึก (ห้ามแสดงเป็น 0)
  const weight = toNumber(item.target_weight);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 gap-y-1 bg-surface py-3.5 pr-2 pl-4">
      <h3 className="font-medium">{exercise?.exercise_name ?? `ท่า #${item.exercise_id}`}</h3>
      <span className="row-span-2 font-display text-3xl leading-none">
        {item.target_sets}×{item.rep_min === item.rep_max ? item.rep_min : `${item.rep_min}–${item.rep_max}`}
      </span>
      <button
        type="button"
        onClick={() => onRemove(item)}
        aria-label={`ลบ ${exercise?.exercise_name ?? "ท่านี้"} ออกจากโปรแกรม`}
        className={`row-span-2 inline-flex h-11 w-11 items-center justify-center rounded-sm text-subtle hover:bg-surface-2 hover:text-danger ${FOCUS_RING}`}
      >
        <Trash2 className="h-5 w-5" aria-hidden="true" />
      </button>
      <p className="text-sm text-muted">
        {[muscle, rpe !== null ? `RPE ${rpe}` : null, `พัก ${formatRest(item.target_rest_seconds)}`]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className={`col-span-3 mt-1 text-sm ${weight === null ? "text-brand-soft" : "text-fg"}`}>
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
  const navigate = useNavigate();
  const [eligible, setEligible] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [removing, setRemoving] = useState(null); // item ที่รอยืนยันลบ
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const removeRef = useRef(null);
  const deleteRef = useRef(null);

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

  // ทุก action ตอบโปรแกรมทั้งก้อน → ใช้แทน state ได้เลย · error แสดง detail จาก backend ตรง ๆ
  async function act(fn, dialogRef) {
    setBusy(true);
    setActionError("");
    try {
      await fn();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
      dialogRef?.current?.close();
    }
  }

  function askRemove(item) {
    setRemoving(item);
    setActionError("");
    removeRef.current?.showModal();
  }

  const confirmRemove = () =>
    act(async () => setProgram(await removeProgramExercise(program.program_id, removing.program_exercise_id)), removeRef);

  // ท่าใหม่: คัดลอก sets/reps/RPE/พัก จากท่าประเภทเดียวกันในวันนั้น · target_weight null · ไม่ส่ง exercise_order
  const addExercises = (dayOrder, items, ids) =>
    act(async () => {
      const isStretch = (id) => Boolean(exerciseMap.get(id)?.is_stretch);
      let latest = null;
      for (const exercise_id of ids) {
        const kind = items.filter((i) => isStretch(i.exercise_id) === isStretch(exercise_id));
        const t = kind[kind.length - 1] ?? items[items.length - 1];
        const rpe = toNumber(t.target_rpe);
        latest = await addProgramExercise(program.program_id, {
          exercise_id,
          day_order: dayOrder,
          target_sets: t.target_sets,
          rep_min: t.rep_min,
          rep_max: t.rep_max,
          target_weight: null,
          ...(rpe !== null ? { target_rpe: rpe } : {}),
          ...(t.target_rest_seconds !== null ? { target_rest_seconds: t.target_rest_seconds } : {}),
        });
        setProgram(latest);
      }
    });

  const confirmDelete = () =>
    act(async () => {
      await deleteProgram(program.program_id); // 204
      deleteRef.current?.close();
      navigate("/programs", { replace: true });
    }, deleteRef);

  function openSheet() {
    if (!eligible) getEligibleExercises().then(setEligible, (err) => setActionError(err.message));
    setSheetOpen(true);
  }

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
            <ErrorBox>{actionError}</ErrorBox>
            <ol className={`space-y-2 transition-opacity ${busy ? "opacity-50" : ""}`} aria-busy={busy}>
              {current.items.map((item) => (
                <ExerciseCard key={item.program_exercise_id} item={item} exercise={exerciseMap.get(item.exercise_id)} onRemove={askRemove} />
              ))}
            </ol>
            <button
              type="button"
              onClick={openSheet}
              disabled={busy}
              className={`flex min-h-12 w-full items-center justify-center gap-2 text-brand hover:bg-surface ${FOCUS_RING}`}
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              เพิ่มท่า
            </button>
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Link to="/programs/new" className={`text-sm text-brand underline underline-offset-2 hover:text-brand-hover ${FOCUS_RING}`}>
          สร้างโปรแกรมใหม่
        </Link>
        <button
          type="button"
          onClick={() => {
            setActionError("");
            deleteRef.current?.showModal();
          }}
          className={`inline-flex min-h-11 items-center gap-2 px-2 text-sm text-danger hover:bg-danger-bg ${FOCUS_RING}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          ลบโปรแกรม
        </button>
      </div>

      {current && (
        <AddExerciseSheet
          open={sheetOpen}
          exercises={eligible ?? []}
          excludeIds={current.items.map((i) => i.exercise_id)}
          onClose={() => setSheetOpen(false)}
          onAdd={(ids) => addExercises(current.dayOrder, current.items, ids)}
        />
      )}
      <ConfirmDialog
        dialogRef={removeRef}
        title={`ลบ ${exerciseMap.get(removing?.exercise_id)?.exercise_name ?? "ท่านี้"} ออกจากโปรแกรม?`}
        body="ประวัติการฝึกของท่านี้ยังอยู่"
        confirmLabel="ลบท่า"
        danger
        busy={busy}
        onConfirm={confirmRemove}
      />
      <ConfirmDialog
        dialogRef={deleteRef}
        title="ลบโปรแกรมนี้?"
        body="ประวัติการฝึกจะยังอยู่"
        confirmLabel="ลบโปรแกรม"
        danger
        busy={busy}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
