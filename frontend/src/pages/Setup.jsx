// ตั้งค่าทีละคำถาม → บันทึก profile/อุปกรณ์/น้ำหนัก → สร้างร่างโปรแกรม → ดู/ปรับ → บันทึก
// /setup = ครบทุกขั้น (หลังสมัคร / ตั้งค่าใหม่) · /programs/new = เฉพาะขั้นของโปรแกรม
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Ban, Heart } from "lucide-react";
import { getProfile } from "../api/profile";
import { getEquipment, getExercises, getUserEquipment } from "../api/equipment";
import { listWeights } from "../api/body";
import { getPreferences } from "../api/preferences";
import { toNumber } from "../lib/format";
import { BIRTH_YEAR_RANGE, FOCUS, GOALS, LEVELS, LOCATION_PRESET, LOCATIONS, MINUTES, STYLES } from "../lib/setupOptions";
import { BTN_GHOST, BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING, INPUT } from "../lib/ui";
import { ChipGroup, ChoiceList, NumberGrid, Ruler, YearPicker } from "../components/setup/Controls";
import PlanBuilder from "../components/setup/PlanBuilder";
import ExercisePicker from "../components/preferences/ExercisePicker";
import { ErrorBox, Spinner } from "../components/Feedback";

const STORE = "wrkt.setup";

const YOGA_MAT = 9;

// ท่าที่ถามสถิติ เลือกตามอุปกรณ์ (มือใหม่ไม่ใช้ Barbell Squat เพราะ generator ข้ามท่าหนักมาก)
function liftsFor(equipment, level) {
  const has = (id) => equipment.includes(id);
  const easy = level === "Beginner" || level === "Novice";
  const squat = has(3) && !easy ? { id: 75, name: "Barbell Squat" } : has(2) ? { id: 94, name: "Dumbbell Goblet Squat" } : has(6) ? { id: 93, name: "Kettlebell Goblet Squat" } : null;
  const bench = has(3) ? { id: 1, name: "Barbell Bench Press" } : has(2) ? { id: 2, name: "Dumbbell Bench Press" } : null;
  return { squat, bench };
}

const EMPTY = {
  name: "",
  gender: null,
  birthYear: 2000,
  height: 170,
  weight: 65,
  level: null,
  location: null,
  equipment: [],
  goal: null,
  focus: [],
  days: null,
  minutes: null,
  split: "auto",
  stretch: false,
  records: {}, // { squat: {kg, reps} | null, bench: ... }
  prefs: {}, // { [exercise_id]: "favorite" | "excluded" } บันทึกจริงตอนสร้างตาราง (PlanBuilder)
};

function QuestionHeader({ title, sub }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-bold leading-tight [text-wrap:balance]">{title}</h1>
      {sub && <p className="mt-2 text-muted">{sub}</p>}
    </div>
  );
}

// ขั้นสุดท้ายก่อนสร้างตาราง: ถามก่อนว่ามีไหม (ไม่โชว์รายการยาวทันที) → มี = เลือกท่า
function PrefsStep({ exercises, prefs, onChange, onDone }) {
  const chosen = Object.keys(prefs).length;
  const [open, setOpen] = useState(chosen > 0);

  function toggle(exercise, type) {
    const id = exercise.exercise_id;
    const copy = { ...prefs };
    if (copy[id] === type) delete copy[id];
    else copy[id] = type;
    onChange(copy);
  }

  if (!open) {
    return (
      <div className="space-y-3">
        <button type="button" onClick={() => setOpen(true)} className={`flex min-h-16 w-full items-center gap-3 rounded-sm border border-line-strong bg-surface px-5 py-3 text-left font-semibold text-fg transition-colors duration-150 hover:bg-surface-2 ${FOCUS_RING}`}>
          <span className="flex shrink-0 items-center gap-1 text-brand">
            <Heart className="h-5 w-5" fill="currentColor" aria-hidden="true" />
            <Ban className="h-5 w-5 text-danger" aria-hidden="true" />
          </span>
          <span>
            <span className="block">มี เลือกท่าเอง</span>
            <span className="block text-sm font-normal text-muted">ท่าที่ชอบ หรือท่าที่เจ็บ/ทำไม่ได้</span>
          </span>
        </button>
        <button type="button" onClick={onDone} className={`${BTN_PRIMARY} min-h-14 w-full text-lg`}>
          ไม่มี สร้างตารางเลย
        </button>
        <p className="pt-2 text-center text-sm text-subtle">ตั้งเพิ่มทีหลังได้ใน ตั้งค่า → ท่าที่ชอบ / ไม่เอา</p>
      </div>
    );
  }
  return (
    <>
      {/* top-[72px] = ใต้แถบความคืบหน้าของหน้านี้ */}
      <ExercisePicker exercises={exercises} prefs={prefs} onToggle={toggle} stickyTop="top-[72px]" />
      <div className="sticky bottom-0 -mx-6 mt-6 bg-ink/95 px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <button type="button" onClick={onDone} className={`${BTN_PRIMARY} min-h-14 w-full text-lg`}>
          {chosen ? `สร้างตาราง (เลือกไว้ ${chosen} ท่า)` : "ไม่เลือก สร้างตารางเลย"}
        </button>
      </div>
    </>
  );
}

// ขั้นถามสถิติท่าหลัก: เคยเล่นไหม → หนักสุดกี่ kg กี่ครั้ง
function LiftStep({ lift, value, onDone }) {
  const [open, setOpen] = useState(Boolean(value));
  const [kg, setKg] = useState(value ? String(value.kg) : "");
  const [reps, setReps] = useState(value ? String(value.reps) : "");
  const [error, setError] = useState("");

  function save() {
    const k = Number(kg);
    const r = Number(reps);
    if (!/^\d{1,3}(\.\d)?$/.test(kg) || k > 999) return setError("น้ำหนัก 0–999 kg");
    if (!/^\d{1,2}$/.test(reps) || r < 1 || r > 20) return setError("ครั้ง 1–20");
    onDone({ kg: k, reps: r });
  }

  if (!open) {
    return (
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onDone(null)} className={BTN_SECONDARY}>
          ไม่เคย
        </button>
        <button type="button" onClick={() => setOpen(true)} className={BTN_PRIMARY}>
          เคย
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-muted">ครั้งที่หนักที่สุดล่าสุด</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm text-muted">kg</span>
          <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} className={`${INPUT} text-center font-display text-3xl`} aria-label={`${lift.name} น้ำหนัก kg`} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-muted">ครั้ง</span>
          <input inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} className={`${INPUT} text-center font-display text-3xl`} aria-label={`${lift.name} จำนวนครั้ง`} />
        </label>
      </div>
      <ErrorBox>{error}</ErrorBox>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onDone(null)} className={BTN_SECONDARY}>
          ไม่แน่ใจ
        </button>
        <button type="button" onClick={save} className={BTN_PRIMARY}>
          บันทึก
        </button>
      </div>
    </div>
  );
}

export default function Setup({ mode = "full" }) {
  const navigate = useNavigate();
  const [boot, setBoot] = useState(null); // { equipmentList, exercises, profile, userEquipment, weights } | { error }
  const [answers, setAnswers] = useState(EMPTY);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState("ask"); // ask | plan

  // โหลดค่าที่มีอยู่แล้วมาเติมให้ (ตั้งค่าใหม่ = แก้จากของเดิม)
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [equipmentList, exercises, profile, userEquipment, weights, savedPrefs] = await Promise.all([
          getEquipment(),
          getExercises(),
          getProfile().catch((err) => (err.status === 404 ? null : Promise.reject(err))),
          getUserEquipment(),
          listWeights().catch(() => []),
          getPreferences().catch(() => []),
        ]);
        if (cancelled) return;
        const owned = userEquipment.map((e) => e.equipment_id);
        const saved = JSON.parse(sessionStorage.getItem(STORE) || "null");
        const fromProfile = profile
          ? {
              name: profile.name ?? "",
              gender: profile.gender,
              birthYear: profile.birth_date ? Number(profile.birth_date.slice(0, 4)) : EMPTY.birthYear,
              height: toNumber(profile.height_cm) ?? EMPTY.height,
              level: profile.fitness_level,
              location: profile.workout_location === "Gym" ? "gym" : owned.length <= 1 ? "home_none" : "home_limited",
              goal: profile.primary_goal,
              days: profile.days_per_week,
              minutes: profile.minutes_per_session,
            }
          : {};
        const latest = toNumber(weights[0]?.weight_kg);
        const prefs = Object.fromEntries(savedPrefs.map((p) => [p.exercise_id, p.preference_type]));
        setAnswers({
          ...EMPTY,
          ...fromProfile,
          equipment: owned,
          weight: latest ?? EMPTY.weight,
          stretch: owned.includes(YOGA_MAT),
          prefs,
          ...(saved?.mode === mode ? saved.answers : {}),
        });
        if (saved?.mode === mode) setIndex(saved.index ?? 0);
        setBoot({ equipmentList, exercises, profile, owned, latestWeight: latest, prefs });
      } catch (err) {
        if (!cancelled) setBoot({ error: err.message });
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const lifts = liftsFor(answers.equipment, answers.level);

  // ลำดับคำถาม (ขั้นที่ไม่เกี่ยวถูกข้ามไปเอง)
  const steps = useMemo(() => {
    const all = [
      "name", "gender", "birth", "height", "weight", "level", "location", "equipment", "goal",
      "focus", "days", "minutes", "style", "stretch", "squat", "bench", "prefs",
    ];
    const program = ["focus", "style", "stretch", "squat", "bench", "prefs"];
    return (mode === "program" ? program : all).filter((s) => {
      if (s === "stretch") return answers.equipment.includes(YOGA_MAT);
      if (s === "squat") return Boolean(lifts.squat);
      if (s === "bench") return Boolean(lifts.bench);
      return true;
    });
  }, [mode, answers.equipment, lifts.squat, lifts.bench]);

  const step = steps[Math.min(index, steps.length - 1)];

  useEffect(() => {
    if (boot && !boot.error) sessionStorage.setItem(STORE, JSON.stringify({ mode, index, answers }));
  }, [boot, mode, index, answers]);

  if (!boot) {
    return (
      <main className="mx-auto max-w-md px-6 py-10">
        <Spinner />
      </main>
    );
  }
  if (boot.error) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-6 py-10">
        <ErrorBox>โหลดข้อมูลไม่สำเร็จ: {boot.error}</ErrorBox>
      </main>
    );
  }
  if (mode === "program" && !boot.profile) return <Navigate to="/setup" replace />;

  const set = (patch) => setAnswers((prev) => ({ ...prev, ...patch }));
  // ค่าตัวเลข: รับได้ทั้งค่าใหม่และฟังก์ชัน (prev) => ค่าใหม่
  const setNumber = (key) => (v) => setAnswers((prev) => ({ ...prev, [key]: typeof v === "function" ? v(prev[key]) : v }));
  const next = () => (index >= steps.length - 1 ? setPhase("plan") : setIndex(index + 1));
  // เลือกแล้วไปต่อเอง (หน่วงนิดให้เห็นว่าเลือกแล้ว)
  const pick = (patch) => {
    set(patch);
    setTimeout(next, 180);
  };
  function back() {
    if (phase === "plan") return setPhase("ask");
    if (index > 0) return setIndex(index - 1);
    navigate(-1);
  }

  const daysPerWeek = mode === "program" ? boot.profile.days_per_week : answers.days ?? 1;

  if (phase === "plan") {
    return (
      <PlanBuilder
        mode={mode}
        answers={answers}
        lifts={lifts}
        boot={boot}
        onBack={back}
        onDone={(programId) => {
          sessionStorage.removeItem(STORE);
          navigate(mode === "program" ? `/programs/${programId}` : "/", { replace: true });
        }}
      />
    );
  }

  let body;
  let nextButton = null; // ขั้นที่ต้องกด "ถัดไป" เอง
  let skippable = false;
  switch (step) {
    case "name":
      body = (
        <>
          <QuestionHeader title="ให้เราเรียกคุณว่าอะไรดี?" />
          <input
            autoFocus
            value={answers.name}
            maxLength={100}
            onChange={(e) => set({ name: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && answers.name.trim() && next()}
            placeholder="ชื่อเล่น"
            aria-label="ชื่อเล่น"
            className={`${INPUT} min-h-16 text-center text-3xl font-bold`}
          />
        </>
      );
      nextButton = { disabled: !answers.name.trim() };
      break;
    case "gender":
      body = (
        <>
          <QuestionHeader title={`สวัสดี ${answers.name.trim()}`} sub="เพศของคุณ" />
          <ChoiceList name="เพศ" value={answers.gender} onPick={(v) => pick({ gender: v })} options={[{ value: "Male", label: "ชาย" }, { value: "Female", label: "หญิง" }]} />
        </>
      );
      skippable = true;
      break;
    case "birth":
      body = (
        <>
          <QuestionHeader title="เกิดปีไหน?" />
          <YearPicker value={answers.birthYear} onChange={(y) => set({ birthYear: y })} from={BIRTH_YEAR_RANGE.from} to={BIRTH_YEAR_RANGE.to} />
        </>
      );
      nextButton = {};
      break;
    case "height":
      body = (
        <>
          <QuestionHeader title="สูงเท่าไหร่?" />
          <Ruler value={answers.height} onChange={setNumber("height")} min={120} max={220} step={1} unit="cm" label="ส่วนสูง" />
        </>
      );
      nextButton = {};
      break;
    case "weight":
      body = (
        <>
          <QuestionHeader title="น้ำหนักตอนนี้?" />
          <Ruler value={answers.weight} onChange={setNumber("weight")} min={30} max={200} step={0.5} unit="kg" label="น้ำหนัก" />
        </>
      );
      nextButton = {};
      break;
    case "level":
      body = (
        <>
          <QuestionHeader title="ประสบการณ์ออกกำลังกาย?" />
          <ChoiceList name="ระดับ" value={answers.level} onPick={(v) => pick({ level: v })} options={LEVELS} />
        </>
      );
      break;
    case "location":
      body = (
        <>
          <QuestionHeader title="เล่นที่ไหนเป็นหลัก?" />
          <ChoiceList
            name="สถานที่"
            value={answers.location}
            onPick={(v) => pick({ location: v, equipment: v === answers.location ? answers.equipment : LOCATION_PRESET[v] })}
            options={LOCATIONS}
          />
        </>
      );
      break;
    case "equipment":
      body = (
        <>
          <QuestionHeader title="มีอุปกรณ์อะไรบ้าง?" sub="เลือกไว้ให้แล้ว แก้ได้" />
          <ChipGroup
            name="อุปกรณ์"
            values={answers.equipment}
            onChange={(v) => set({ equipment: v })}
            options={boot.equipmentList.map((e) => ({ value: e.equipment_id, label: e.equipment_name }))}
          />
        </>
      );
      nextButton = { disabled: answers.equipment.length === 0 };
      break;
    case "goal":
      body = (
        <>
          <QuestionHeader title="เป้าหมายหลัก?" />
          <ChoiceList name="เป้าหมาย" value={answers.goal} onPick={(v) => pick({ goal: v })} options={GOALS} />
        </>
      );
      break;
    case "focus":
      body = (
        <>
          <QuestionHeader title="อยากเน้นส่วนไหน?" sub="สูงสุด 3 ส่วน" />
          <ChipGroup name="ส่วนที่เน้น" values={answers.focus} onChange={(v) => set({ focus: v })} options={FOCUS} max={3} />
        </>
      );
      nextButton = { label: answers.focus.length ? "ถัดไป" : "ไม่เน้นส่วนไหน" };
      break;
    case "days":
      body = (
        <>
          <QuestionHeader title="สัปดาห์ละกี่วัน?" />
          <NumberGrid
            name="วันต่อสัปดาห์"
            unit="วัน"
            values={[1, 2, 3, 4, 5, 6, 7]}
            value={answers.days}
            onPick={(n) => set({ days: n, split: STYLES.find((s) => s.value === answers.split)?.minDays > n ? "auto" : answers.split })}
          />
        </>
      );
      nextButton = { disabled: !answers.days };
      break;
    case "minutes":
      body = (
        <>
          <QuestionHeader title="ครั้งละนานแค่ไหน?" />
          <ChoiceList name="เวลาต่อครั้ง" value={answers.minutes} onPick={(v) => pick({ minutes: v })} options={MINUTES} />
        </>
      );
      break;
    case "style":
      body = (
        <>
          <QuestionHeader title="แบ่งวันฝึกแบบไหน?" />
          <ChoiceList
            name="สไตล์"
            value={answers.split}
            onPick={(v) => set({ split: v })}
            options={STYLES.map((s) => ({ ...s, disabled: daysPerWeek < s.minDays, hint: daysPerWeek < s.minDays ? `ต้อง ${s.minDays} วันขึ้นไป` : null }))}
          />
        </>
      );
      nextButton = { disabled: !answers.split };
      break;
    case "stretch":
      body = (
        <>
          <QuestionHeader title="ปิดท้ายด้วยท่ายืดเหยียด?" />
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => pick({ stretch: false })} className={BTN_SECONDARY}>
              ไม่
            </button>
            <button type="button" onClick={() => pick({ stretch: true })} className={BTN_PRIMARY}>
              ใช่
            </button>
          </div>
        </>
      );
      break;
    case "squat":
    case "bench": {
      const lift = lifts[step];
      body = (
        <>
          <QuestionHeader title={`เคยเล่น ${lift.name} ไหม?`} sub="ช่วยตั้งน้ำหนักเริ่มต้นให้" />
          <LiftStep key={step} lift={lift} value={answers.records[step]} onDone={(rec) => pick({ records: { ...answers.records, [step]: rec } })} />
        </>
      );
      break;
    }
    case "prefs":
      body = (
        <>
          <QuestionHeader title="มีท่าที่ชอบ หรือไม่สะดวกเล่นเป็นพิเศษไหม?" sub="ท่าที่ชอบ ระบบจะเลือกก่อน · ท่าที่ไม่เอา ระบบจะไม่ใส่ในตาราง" />
          <PrefsStep
            exercises={boot.exercises.filter((e) => !e.is_stretch && answers.equipment.includes(e.equipment_id))}
            prefs={answers.prefs ?? {}}
            onChange={(prefs) => set({ prefs })}
            onDone={next}
          />
        </>
      );
      break;
    default:
      body = null;
  }

  const progress = ((index + 1) / (steps.length + 1)) * 100;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col px-6 pb-8">
      <header className="sticky top-0 z-10 -mx-6 bg-ink/95 px-6 pt-3 pb-4 backdrop-blur">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={back}
            aria-label="ย้อนกลับ"
            disabled={index === 0 && mode === "full"}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-sm text-fg hover:bg-surface disabled:invisible ${FOCUS_RING}`}
          >
            <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <div
            role="progressbar"
            aria-label="ความคืบหน้า"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-line-strong"
          >
            <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
          {skippable ? (
            <button type="button" onClick={next} className={`${BTN_GHOST} min-h-11 px-3 text-sm`}>
              ข้าม
            </button>
          ) : (
            <span className="w-11" aria-hidden="true" />
          )}
        </div>
      </header>

      <section key={step} className="flex-1 pt-6">
        {body}
      </section>

      {nextButton && (
        <button type="button" onClick={next} disabled={nextButton.disabled} className={`${BTN_PRIMARY} mt-8 min-h-14 w-full text-lg`}>
          {nextButton.label ?? "ถัดไป"}
        </button>
      )}
    </main>
  );
}
