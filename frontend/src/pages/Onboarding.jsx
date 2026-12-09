import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  HeartPulse,
  House,
  LoaderCircle,
  Sprout,
  Target,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import { getProfile, patchProfile } from "../api/profile";
import {
  getEligibleExercises,
  getEquipment,
  getUserEquipment,
  patchUserEquipment,
} from "../api/equipment";

// ค่าที่ส่งต้องเป็นภาษาอังกฤษตรงตาม backend; label เป็นภาษาไทย
const FITNESS_LEVELS = [
  { value: "Beginner", label: "มือใหม่", icon: Sprout },
  { value: "Intermediate", label: "ระดับกลาง", icon: TrendingUp },
  { value: "Advanced", label: "ขั้นสูง", icon: Trophy },
];
const GOALS = [
  { value: "Build muscle", label: "เพิ่มกล้ามเนื้อ", icon: Dumbbell },
  { value: "Lose fat", label: "ลดไขมัน", icon: Flame },
  { value: "General fitness", label: "สุขภาพทั่วไป", icon: HeartPulse },
];
const LOCATIONS = [
  { value: "Home", label: "ที่บ้าน", icon: House },
  { value: "Gym", label: "ที่ยิม", icon: Building2 },
];
const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7];
const MINUTE_PRESETS = [30, 45, 60, 90];
const PROFILE_FIELDS = [
  "fitness_level",
  "primary_goal",
  "workout_location",
  "days_per_week",
  "minutes_per_session",
];
const FIELD_LABELS = {
  fitness_level: "ระดับประสบการณ์",
  primary_goal: "เป้าหมายหลัก",
  workout_location: "สถานที่ออกกำลังกาย",
  days_per_week: "จำนวนวันต่อสัปดาห์",
  minutes_per_session: "เวลาต่อครั้ง",
  equipment: "อุปกรณ์",
};
const EMPTY_FORM = {
  fitness_level: "",
  primary_goal: "",
  workout_location: "",
  days_per_week: null,
  minutes_per_session: "",
};

// ขั้นของฟอร์ม: ช่องไหนอยู่ขั้นไหน (ใช้ตรวจทีละขั้น)
const STEPS = [
  {
    title: "ระดับและเป้าหมาย",
    hint: "บอกเราว่าคุณอยู่ระดับไหน และอยากได้อะไรจากการฝึก",
    icon: Target,
    fields: ["fitness_level", "primary_goal"],
  },
  {
    title: "สถานที่และเวลา",
    hint: "ฝึกที่ไหน กี่วันต่อสัปดาห์ และครั้งละกี่นาที",
    icon: CalendarDays,
    fields: ["workout_location", "days_per_week", "minutes_per_session"],
  },
  {
    title: "อุปกรณ์ที่มี",
    hint: "ระบบจะเลือกเฉพาะท่าที่เล่นได้กับอุปกรณ์ที่คุณมี",
    icon: Dumbbell,
    fields: ["equipment"],
  },
];

function toForm(profile) {
  if (!profile) return EMPTY_FORM;
  return {
    fitness_level: profile.fitness_level ?? "",
    primary_goal: profile.primary_goal ?? "",
    workout_location: profile.workout_location ?? "",
    days_per_week: profile.days_per_week ?? null,
    minutes_per_session: profile.minutes_per_session ?? "",
  };
}

// แปลงฟอร์มเป็นค่าที่ส่ง API; ช่องว่างคงเป็น null
function toPayloadValue(field, value) {
  if (field === "minutes_per_session") return value === "" ? null : Number(value);
  return value === "" ? null : value;
}

// วงแหวน focus สำหรับคนใช้คีย์บอร์ด (แสดงเฉพาะตอนกด Tab ไม่แสดงตอนคลิก)
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

function RequiredMark() {
  return (
    <span className="ml-0.5 text-danger" aria-hidden="true">
      *
    </span>
  );
}

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-2 text-sm font-medium text-danger">
      {message}
    </p>
  );
}

// ตัวเลือกแบบปุ่ม: ถ้า option มี icon จะแสดงเป็นการ์ดใหญ่ ไม่มีจะเป็นปุ่มเล็ก
function ChoiceGroup({ id, label, options, value, onChange, required, error, children }) {
  const errorId = `${id}-error`;
  const asCards = options.some((option) => option.icon);
  return (
    <fieldset id={id} tabIndex={-1} aria-describedby={error ? errorId : undefined} className="outline-none">
      <legend className="mb-2 text-sm font-semibold text-muted">
        {label}
        {required && <RequiredMark />}
      </legend>
      <div className={asCards ? "grid grid-cols-2 gap-2 sm:grid-cols-3" : "flex flex-wrap gap-2"}>
        {options.map((option) => {
          const selected = option.value === value;
          const Icon = option.icon;
          const stateClass = selected
            ? "border-brand bg-brand text-on-brand"
            : error
              ? "border-danger bg-surface text-muted hover:bg-surface-2"
              : "border-line-strong bg-surface text-muted hover:border-brand hover:bg-surface-2";
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`rounded-sm border text-sm font-medium transition-colors duration-150 ${FOCUS_RING} ${stateClass} ${
                asCards
                  ? "flex min-h-20 flex-col items-center justify-center gap-1.5 px-3 py-3"
                  : "min-h-11 px-4 py-2"
              }`}
            >
              {Icon && <Icon className="h-6 w-6" aria-hidden="true" />}
              {option.label}
            </button>
          );
        })}
      </div>
      {children}
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}

// หัวข้อของแต่ละส่วน (ไอคอน + ชื่อ + คำอธิบาย) ใช้ทั้งโหมดทีละขั้นและโหมดแก้ไข
function SectionHeading({ index, headingRef }) {
  const { icon: Icon, title, hint } = STEPS[index];
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-1 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
      <div>
        <h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="text-lg font-bold outline-none">
          {title}
        </h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>
    </div>
  );
}

// หัวขั้น: "ขั้นที่ 1/3" + แถบความคืบหน้า
function StepHeader({ step, headingRef }) {
  return (
    <div className="space-y-3">
      <p className="flex items-baseline gap-2 text-sm font-semibold text-brand">
        <span className="font-display text-3xl leading-none">
          {String(step + 1).padStart(2, "0")}
          <span className="text-subtle">/{String(STEPS.length).padStart(2, "0")}</span>
        </span>
        ขั้นที่ {step + 1} จาก {STEPS.length}
      </p>
      <div
        className="flex gap-1.5"
        role="progressbar"
        aria-label="ความคืบหน้าการตั้งค่า"
        aria-valuemin={1}
        aria-valuemax={STEPS.length}
        aria-valuenow={step + 1}
        aria-valuetext={`ขั้นที่ ${step + 1} จาก ${STEPS.length}`}
      >
        {STEPS.map((s, index) => (
          <div
            key={s.title}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
              index <= step ? "bg-brand" : "bg-line-strong"
            }`}
          />
        ))}
      </div>
      <div className="pt-2">
        <SectionHeading index={step} headingRef={headingRef} />
      </div>
    </div>
  );
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({}); // { fieldId: ข้อความ }
  const [step, setStep] = useState(0);
  // มี profile อยู่แล้วตอนเปิดหน้า = โหมดแก้ไข: แสดงทุกส่วนเรียงลงมา ไม่ต้องกดถัดไป
  const [editMode, setEditMode] = useState(false);
  const alertRef = useRef(null);
  const headingRef = useRef(null);

  const [savedProfile, setSavedProfile] = useState(null); // null = ยังไม่มี profile
  const [form, setForm] = useState(EMPTY_FORM);

  const [equipment, setEquipment] = useState([]);
  const [originalIds, setOriginalIds] = useState(new Set());
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [eligibleCount, setEligibleCount] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const profilePromise = getProfile().catch((err) => {
          if (err.status === 404) return null; // ยังไม่มี profile → ฟอร์มว่าง
          throw err;
        });
        const [profile, allEquipment, userEquipment, eligible] = await Promise.all([
          profilePromise,
          getEquipment(),
          getUserEquipment(),
          getEligibleExercises(),
        ]);
        if (cancelled) return;
        const ids = new Set(userEquipment.map((item) => item.equipment_id));
        setSavedProfile(profile);
        setEditMode(profile !== null);
        setForm(toForm(profile));
        setEquipment(allEquipment);
        setOriginalIds(ids);
        setSelectedIds(new Set(ids));
        setEligibleCount(eligible.length);
      } catch (err) {
        if (!cancelled) setLoadError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const groups = useMemo(() => {
    const map = new Map();
    for (const item of equipment) {
      // backend เก็บ category ของ Bodyweight เป็นข้อความ "None"
      const key =
        !item.category || item.category === "None" ? "ไม่ใช้อุปกรณ์" : item.category;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return [...map.entries()];
  }, [equipment]);

  const clearFieldError = (fieldId) =>
    setFieldErrors((prev) => {
      if (!prev[fieldId]) return prev;
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    clearFieldError(field);
  };

  const changeEquipment = (updater) => {
    setSelectedIds(updater);
    clearFieldError("equipment");
  };

  const toggleEquipment = (id) =>
    changeEquipment((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // ติ๊กหรือเอาออกทั้งหมวด
  const setGroup = (ids, pick) =>
    changeEquipment((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (pick) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  // ปุ่มตั้งค่าเร็ว: ติ๊กบนหน้าจอเท่านั้น ยังไม่บันทึก
  const presetGym = () => changeEquipment(new Set(equipment.map((item) => item.equipment_id)));
  const presetHome = () =>
    changeEquipment(
      new Set(
        equipment
          .filter((item) => item.equipment_name.toLowerCase() === "bodyweight")
          .map((item) => item.equipment_id),
      ),
    );

  // คืนค่า { fieldId: ข้อความ } ของทุกช่อง เรียงตามลำดับขั้น
  function validate() {
    const errors = {};
    // ทุกช่องต้องมีค่าเสมอ รวมถึงโหมดแก้ไข (กันลบช่องนาทีจนว่างแล้วกดบันทึกได้)
    for (const field of PROFILE_FIELDS) {
      if (toPayloadValue(field, form[field]) === null) {
        errors[field] = `กรุณาเลือก${FIELD_LABELS[field]}`;
      }
    }
    const minutes = form.minutes_per_session;
    if (minutes !== "" && (!Number.isInteger(Number(minutes)) || Number(minutes) <= 0)) {
      errors.minutes_per_session = "เวลาต่อครั้งต้องเป็นจำนวนนาทีเต็มที่มากกว่า 0";
    }
    if (selectedIds.size === 0) {
      errors.equipment = "เลือกอุปกรณ์อย่างน้อย 1 ชิ้น (ถ้าไม่มีอุปกรณ์ ให้เลือก Bodyweight)";
    }
    return errors;
  }

  // เฉพาะ error ของช่องในขั้นที่ระบุ
  function errorsForStep(index, errors) {
    return Object.fromEntries(
      Object.entries(errors).filter(([field]) => STEPS[index].fields.includes(field)),
    );
  }

  // เปลี่ยนขั้นแล้วย้าย focus ไปที่หัวข้อขั้นใหม่ (ให้คนใช้คีย์บอร์ด/screen reader รู้ว่าเปลี่ยนหน้า)
  const [stepChanges, setStepChanges] = useState(0);
  useEffect(() => {
    if (stepChanges > 0) headingRef.current?.focus();
  }, [stepChanges]);

  function goToStep(index, { focusHeading = true } = {}) {
    setStep(index);
    setSaveError("");
    if (focusHeading) {
      setStepChanges((n) => n + 1);
      window.scrollTo({ top: 0 });
    }
  }

  // แสดง error ของขั้นนั้น แล้ว focus ช่องแรกที่ผิด
  function showStepErrors(errors) {
    setSaveError("");
    setFieldErrors(errors);
    const firstField = Object.keys(errors)[0];
    requestAnimationFrame(() => {
      const target = document.getElementById(firstField);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
    });
  }

  function handleNext() {
    const errors = errorsForStep(step, validate());
    if (Object.keys(errors).length > 0) {
      showStepErrors(errors);
      return;
    }
    setFieldErrors({});
    goToStep(step + 1);
  }

  async function handleSave() {
    const errors = validate();
    if (Object.keys(errors).length > 0 && editMode) {
      showStepErrors(errors); // ทุกช่องอยู่บนหน้าเดียวกันแล้ว
      return;
    }
    if (Object.keys(errors).length > 0) {
      // ย้อนไปขั้นแรกที่ยังมีช่องผิด
      const badStep = STEPS.findIndex((_, index) => Object.keys(errorsForStep(index, errors)).length > 0);
      // ไม่ focus หัวข้อ เพราะจะ focus ช่องที่ผิดแทน
      if (badStep !== step) goToStep(badStep, { focusHeading: false });
      showStepErrors(errorsForStep(badStep, errors));
      return;
    }
    setFieldErrors({});
    setSaveError("");
    setSaving(true);
    try {
      // 1) Profile: ส่งเฉพาะช่องที่เปลี่ยน (หรือครบ 5 ช่องถ้ายังไม่มี profile)
      const changes = {};
      for (const field of PROFILE_FIELDS) {
        const value = toPayloadValue(field, form[field]);
        if (value === null) continue;
        if (!savedProfile || savedProfile[field] !== value) changes[field] = value;
      }
      if (Object.keys(changes).length > 0) {
        const updated = await patchProfile(changes);
        setSavedProfile(updated);
      }

      // 2) Equipment: ส่งเป็นส่วนต่างจากค่าที่โหลดมา
      const add = [...selectedIds].filter((id) => !originalIds.has(id));
      const remove = [...originalIds].filter((id) => !selectedIds.has(id));
      if (add.length > 0 || remove.length > 0) {
        const updated = await patchUserEquipment({ add, remove });
        const ids = new Set(updated.map((item) => item.equipment_id));
        setOriginalIds(ids);
        setSelectedIds(new Set(ids));
      }

      navigate("/programs");
    } catch (err) {
      setSaveError(`บันทึกไม่สำเร็จ: ${err.message}`);
      requestAnimationFrame(() => alertRef.current?.focus());
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }
  if (loadError) {
    return (
      <div role="alert" className="rounded-sm border border-danger/40 bg-danger-bg p-4 text-danger">
        โหลดข้อมูลไม่สำเร็จ: {loadError}
      </div>
    );
  }

  const equipmentChanged =
    selectedIds.size !== originalIds.size || [...selectedIds].some((id) => !originalIds.has(id));
  const isLastStep = editMode || step === STEPS.length - 1;
  const showsStep = (index) => editMode || step === index;
  // ในโหมดแก้ไข แต่ละส่วนมีหัวข้อของตัวเองและเส้นคั่น
  const editHeading = (index) =>
    editMode && (
      <div className={index > 0 ? "border-t border-line pt-6" : undefined}>
        <SectionHeading index={index} />
      </div>
    );
  const required = true; // ทุกช่องบังคับ ทั้งตอนเริ่มใช้งานและตอนแก้ไข

  return (
    <div className="space-y-6">
      <div>
        <h1>
          <span className="block font-display text-6xl leading-[0.9]">SETUP</span>
          <span className="mt-1 block text-lg font-bold">ตั้งค่าผู้ใช้</span>
        </h1>
        <p className="text-sm text-muted">
          {savedProfile
            ? "แก้ไขข้อมูลที่ต้องการ แล้วกดบันทึกท้ายหน้า"
            : "เริ่มต้นใช้งาน — ตอบ 3 ขั้นสั้น ๆ เพื่อให้ระบบจัดโปรแกรมให้"}
        </p>
      </div>

      <section className="space-y-6 rounded-sm border border-line bg-surface p-5">
        {!editMode && <StepHeader step={step} headingRef={headingRef} />}

        {required && step < 2 && (
          <p className="text-sm text-muted">
            ช่องที่มี <span className="text-danger">*</span> ต้องกรอก
          </p>
        )}

        {showsStep(0) && (
          <div className="space-y-6">
            {editHeading(0)}
            <ChoiceGroup
              id="fitness_level"
              label={FIELD_LABELS.fitness_level}
              options={FITNESS_LEVELS}
              value={form.fitness_level}
              onChange={(v) => setField("fitness_level", v)}
              required={required}
              error={fieldErrors.fitness_level}
            />
            <ChoiceGroup
              id="primary_goal"
              label={FIELD_LABELS.primary_goal}
              options={GOALS}
              value={form.primary_goal}
              onChange={(v) => setField("primary_goal", v)}
              required={required}
              error={fieldErrors.primary_goal}
            />
          </div>
        )}

        {showsStep(1) && (
          <div className="space-y-6">
            {editHeading(1)}
            <ChoiceGroup
              id="workout_location"
              label={FIELD_LABELS.workout_location}
              options={LOCATIONS}
              value={form.workout_location}
              onChange={(v) => setField("workout_location", v)}
              required={required}
              error={fieldErrors.workout_location}
            />
            <ChoiceGroup
              id="days_per_week"
              label={FIELD_LABELS.days_per_week}
              options={DAY_OPTIONS.map((d) => ({ value: d, label: `${d} วัน` }))}
              value={form.days_per_week}
              onChange={(v) => setField("days_per_week", v)}
              required={required}
              error={fieldErrors.days_per_week}
            />
            <ChoiceGroup
              id="minutes_per_session"
              label={`${FIELD_LABELS.minutes_per_session} (นาที)`}
              options={MINUTE_PRESETS.map((m) => ({ value: m, label: `${m} นาที` }))}
              value={Number(form.minutes_per_session)}
              onChange={(v) => setField("minutes_per_session", v)}
              required={required}
              error={fieldErrors.minutes_per_session}
            >
              <label className="mt-3 flex items-center gap-2 text-sm text-muted">
                หรือพิมพ์เอง
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={form.minutes_per_session}
                  onChange={(e) => setField("minutes_per_session", e.target.value)}
                  aria-invalid={fieldErrors.minutes_per_session ? true : undefined}
                  aria-describedby={
                    fieldErrors.minutes_per_session ? "minutes_per_session-error" : undefined
                  }
                  className={`min-h-11 w-24 rounded-sm border px-3 py-2 text-base ${FOCUS_RING} ${
                    fieldErrors.minutes_per_session ? "border-danger" : "border-line-strong"
                  }`}
                />
                นาที
              </label>
            </ChoiceGroup>
          </div>
        )}

        {showsStep(2) && (
          <div className="space-y-5">
            {editHeading(2)}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted">ตั้งค่าเร็ว:</span>
              <button
                type="button"
                onClick={presetGym}
                className={`inline-flex min-h-11 items-center gap-2 rounded-sm border border-line-strong bg-surface px-4 py-2 text-sm transition-colors duration-150 hover:bg-surface-2 ${FOCUS_RING}`}
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                ยิม (เลือกทั้งหมด)
              </button>
              <button
                type="button"
                onClick={presetHome}
                className={`inline-flex min-h-11 items-center gap-2 rounded-sm border border-line-strong bg-surface px-4 py-2 text-sm transition-colors duration-150 hover:bg-surface-2 ${FOCUS_RING}`}
              >
                <House className="h-4 w-4" aria-hidden="true" />
                ที่บ้าน (Bodyweight)
              </button>
            </div>
            <p className="text-sm text-muted" aria-live="polite">
              เลือกแล้ว {selectedIds.size} จาก {equipment.length} ชิ้น
              {equipmentChanged && " · ยังไม่ได้บันทึก"}
            </p>

            <div
              id="equipment"
              tabIndex={-1}
              aria-describedby={fieldErrors.equipment ? "equipment-error" : undefined}
              className="space-y-5 outline-none"
            >
              {groups.map(([category, items], groupIndex) => {
                const ids = items.map((item) => item.equipment_id);
                const pickedCount = ids.filter((id) => selectedIds.has(id)).length;
                const allPicked = pickedCount === ids.length;
                const labelId = `equipment-group-${groupIndex}`;
                return (
                <fieldset key={category} aria-labelledby={labelId}>
                  {/* หัวหมวด + ปุ่มติ๊ก/เอาออกทั้งหมวด (บางยิมไม่ได้มีครบทุกอย่าง) */}
                  <legend className="mb-2 flex w-full items-center justify-between gap-2">
                    <span id={labelId} className="text-sm font-semibold text-muted">
                      {category}
                      <span className="ml-1.5 font-normal text-subtle">
                        ({pickedCount}/{ids.length})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setGroup(ids, !allPicked)}
                      aria-label={`${allPicked ? "เอาออกทั้งหมด" : "เลือกทั้งหมด"}ในหมวด ${category}`}
                      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-brand transition-colors duration-150 hover:bg-surface-2 ${FOCUS_RING}`}
                    >
                      {allPicked ? (
                        <X className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <CheckCheck className="h-4 w-4" aria-hidden="true" />
                      )}
                      {allPicked ? "เอาออกทั้งหมด" : "เลือกทั้งหมด"}
                    </button>
                  </legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {items.map((item) => {
                      const checked = selectedIds.has(item.equipment_id);
                      return (
                        <label
                          key={item.equipment_id}
                          className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-sm border px-3 py-2 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                            checked
                              ? "border-brand/60 bg-brand/10"
                              : "border-line hover:bg-surface-2"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEquipment(item.equipment_id)}
                            className="h-5 w-5 accent-brand focus-visible:outline-none"
                          />
                          <span className="text-sm">{item.equipment_name}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                );
              })}
            </div>

            {fieldErrors.equipment ? (
              <FieldError id="equipment-error" message={fieldErrors.equipment} />
            ) : selectedIds.size === 0 ? (
              <p className="rounded-sm border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
                ต้องเลือกอุปกรณ์อย่างน้อย 1 ชิ้น (ถ้าไม่มีอุปกรณ์ ให้เลือก Bodyweight)
              </p>
            ) : (
              eligibleCount !== null && (
                <p className="text-sm text-muted">
                  อุปกรณ์ที่บันทึกไว้ล่าสุดเล่นได้ {eligibleCount} ท่า
                  {eligibleCount === 0 && " — ยังไม่มีท่าที่เล่นได้ ต้องเลือกอุปกรณ์อย่างน้อย 1 ชิ้น"}
                </p>
              )
            )}
          </div>
        )}

        {saveError && (
          <div
            ref={alertRef}
            role="alert"
            tabIndex={-1}
            className="rounded-sm border border-danger/40 bg-danger-bg p-3 text-sm text-danger outline-none focus-visible:ring-2 focus-visible:ring-danger"
          >
            {saveError}
          </div>
        )}

        <div className="flex gap-3 border-t border-line pt-5">
          {!editMode && step > 0 && (
            <button
              type="button"
              onClick={() => {
                setFieldErrors({});
                goToStep(step - 1);
              }}
              disabled={saving}
              className={`inline-flex min-h-12 items-center justify-center gap-1 rounded-sm border border-line-strong bg-surface px-4 py-3 font-semibold text-muted transition-colors duration-150 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              ย้อนกลับ
            </button>
          )}
          <button
            type="button"
            onClick={isLastStep ? handleSave : handleNext}
            disabled={saving}
            className={`inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-sm bg-brand px-4 py-3 font-semibold text-on-brand transition-colors duration-150 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`}
          >
            {isLastStep ? (
              saving ? (
                <>
                  <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                  กำลังบันทึก...
                </>
              ) : (
                <>
                  <Check className="h-5 w-5" aria-hidden="true" />
                  {editMode ? "บันทึกการเปลี่ยนแปลง" : "เสร็จสิ้น · บันทึก"}
                </>
              )
            ) : (
              <>
                ถัดไป
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
