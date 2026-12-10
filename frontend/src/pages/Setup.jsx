// ตั้งค่าทีละคำถาม → บันทึก profile/อุปกรณ์/น้ำหนัก → สร้างร่างโปรแกรม → ดู/ปรับ → บันทึก
// /setup = ครบทุกขั้น (หลังสมัคร / ตั้งค่าใหม่) · /programs/new = เฉพาะขั้นของโปรแกรม
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpDown,
  Building2,
  Dumbbell,
  PersonStanding,
  Repeat,
  Sparkles,
} from "lucide-react";
import { getProfile } from "../api/profile";
import { getEquipment, getExercises, getUserEquipment } from "../api/equipment";
import { listWeights } from "../api/body";
import { toNumber } from "../lib/format";
import { BTN_GHOST, BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING, INPUT } from "../lib/ui";
import { ChipGroup, ChoiceList, NumberGrid, Ruler, YearPicker } from "../components/setup/Controls";
import PlanBuilder from "../components/setup/PlanBuilder";
import { ErrorBox, Spinner } from "../components/Feedback";

const STORE = "wrkt.setup";
const THIS_YEAR = new Date().getFullYear();

const LEVELS = [
  { value: "Beginner", label: "มือใหม่", hint: "เพิ่งเริ่ม" },
  { value: "Novice", label: "เริ่มคล่อง", hint: "ทำท่าพื้นฐานได้" },
  { value: "Intermediate", label: "ระดับกลาง", hint: "เล่นสม่ำเสมอ ท่าถูกต้อง" },
  { value: "Advanced", label: "ขั้นสูง", hint: "ฝึกตามโปรแกรมจริงจัง" },
  { value: "Expert", label: "ผู้เชี่ยวชาญ", hint: "เทรนเนอร์ / นักกีฬา" },
];
const LOCATIONS = [
  { value: "gym", label: "ยิม", hint: "เครื่อง ฟรีเวท ครบ", icon: Building2 },
  { value: "home_limited", label: "บ้าน มีอุปกรณ์", hint: "ดัมเบล ยางยืด ฯลฯ", icon: Dumbbell },
  { value: "home_none", label: "บ้าน ไม่มีอุปกรณ์", hint: "ใช้น้ำหนักตัว", icon: PersonStanding },
];
// อุปกรณ์ที่เลือกให้ก่อนตามสถานที่ (ผู้ใช้แก้ได้ในขั้นถัดไป)
const LOCATION_PRESET = {
  gym: [1, 2, 3, 4, 5, 8, 9, 10, 17, 18],
  home_limited: [1, 2, 9],
  home_none: [1],
};
const GOALS = [
  { value: "Build muscle", label: "เพิ่มกล้ามเนื้อ" },
  { value: "Lose fat", label: "ลดไขมัน" },
  { value: "Lose fat and build muscle", label: "ลดไขมัน + เพิ่มกล้าม" },
  { value: "Maintain weight", label: "คงน้ำหนัก" },
  { value: "General fitness", label: "สุขภาพทั่วไป" },
];
const FOCUS = [
  { value: "Chest", label: "อก" },
  { value: "Back", label: "หลัง" },
  { value: "Shoulders", label: "ไหล่" },
  { value: "Biceps", label: "หน้าแขน" },
  { value: "Triceps", label: "หลังแขน" },
  { value: "Legs", label: "ขา" },
  { value: "Core", label: "หน้าท้อง" },
];
const MINUTES = [
  { value: 30, label: "30 นาที" },
  { value: 45, label: "45 นาที" },
  { value: 60, label: "1 ชั่วโมง", badge: "แนะนำ" },
  { value: 90, label: "1 ชั่วโมงครึ่ง" },
  { value: 120, label: "2 ชั่วโมง" },
];
const STYLES = [
  { value: "auto", label: "ให้ระบบเลือก", badge: "แนะนำ", icon: Sparkles, minDays: 1 },
  { value: "full_body", label: "ทั้งตัวทุกครั้ง", icon: PersonStanding, minDays: 1 },
  { value: "upper_lower", label: "บน / ล่าง", icon: ArrowUpDown, minDays: 2 },
  { value: "push_pull_legs", label: "ดัน / ดึง / ขา", icon: Repeat, minDays: 3 },
];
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
};

function QuestionHeader({ title, sub }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-bold leading-tight [text-wrap:balance]">{title}</h1>
      {sub && <p className="mt-2 text-muted">{sub}</p>}
    </div>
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
        const [equipmentList, exercises, profile, userEquipment, weights] = await Promise.all([
          getEquipment(),
          getExercises(),
          getProfile().catch((err) => (err.status === 404 ? null : Promise.reject(err))),
          getUserEquipment(),
          listWeights().catch(() => []),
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
        setAnswers({
          ...EMPTY,
          ...fromProfile,
          equipment: owned,
          weight: latest ?? EMPTY.weight,
          stretch: owned.includes(YOGA_MAT),
          ...(saved?.mode === mode ? saved.answers : {}),
        });
        if (saved?.mode === mode) setIndex(saved.index ?? 0);
        setBoot({ equipmentList, exercises, profile, owned, latestWeight: latest });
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
      "focus", "days", "minutes", "style", "stretch", "squat", "bench",
    ];
    const program = ["focus", "style", "stretch", "squat", "bench"];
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
          <YearPicker value={answers.birthYear} onChange={(y) => set({ birthYear: y })} from={THIS_YEAR - 80} to={THIS_YEAR - 12} />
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
            onPick={(n) => pick({ days: n, split: STYLES.find((s) => s.value === answers.split)?.minDays > n ? "auto" : answers.split })}
          />
        </>
      );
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
            onPick={(v) => pick({ split: v })}
            options={STYLES.map((s) => ({ ...s, disabled: daysPerWeek < s.minDays, hint: daysPerWeek < s.minDays ? `ต้อง ${s.minDays} วันขึ้นไป` : null }))}
          />
        </>
      );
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
