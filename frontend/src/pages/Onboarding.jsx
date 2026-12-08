import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getProfile, patchProfile } from "../api/profile";
import {
  getEligibleExercises,
  getEquipment,
  getUserEquipment,
  patchUserEquipment,
} from "../api/equipment";

// ค่าที่ส่งต้องเป็นภาษาอังกฤษตรงตาม backend; label เป็นภาษาไทย
const FITNESS_LEVELS = [
  { value: "Beginner", label: "มือใหม่" },
  { value: "Intermediate", label: "ระดับกลาง" },
  { value: "Advanced", label: "ขั้นสูง" },
];
const GOALS = [
  { value: "Build muscle", label: "เพิ่มกล้ามเนื้อ" },
  { value: "Lose fat", label: "ลดไขมัน" },
  { value: "General fitness", label: "สุขภาพทั่วไป" },
];
const LOCATIONS = [
  { value: "Home", label: "ที่บ้าน" },
  { value: "Gym", label: "ที่ยิม" },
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
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";

function RequiredMark() {
  return (
    <span className="ml-0.5 text-red-600" aria-hidden="true">
      *
    </span>
  );
}

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-2 text-sm font-medium text-red-700">
      {message}
    </p>
  );
}

function ChoiceGroup({ id, label, options, value, onChange, required, error, children }) {
  const errorId = `${id}-error`;
  return (
    <fieldset id={id} tabIndex={-1} aria-describedby={error ? errorId : undefined} className="outline-none">
      <legend className="mb-2 text-sm font-semibold text-slate-700">
        {label}
        {required && <RequiredMark />}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`min-h-11 rounded-lg border px-4 py-2 text-sm font-medium transition-colors duration-150 ${FOCUS_RING} ${
                selected
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : error
                    ? "border-red-400 bg-white text-slate-700 hover:bg-slate-100"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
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

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

export default function Onboarding() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({}); // { fieldId: ข้อความ }
  const alertRef = useRef(null);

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

  // คืนค่า { fieldId: ข้อความ } เรียงตามลำดับบนหน้าจอ
  function validate() {
    const errors = {};
    if (!savedProfile) {
      for (const field of PROFILE_FIELDS) {
        if (toPayloadValue(field, form[field]) === null) {
          errors[field] = `กรุณาเลือก${FIELD_LABELS[field]}`;
        }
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

  // ย้าย focus ไปที่กล่อง error หลังบันทึกไม่ผ่าน (ให้คนใช้คีย์บอร์ด/screen reader รู้)
  // นับเฉพาะครั้งที่กดบันทึกแล้วไม่ผ่าน เพื่อไม่ให้ focus กระโดดตอนผู้ใช้กำลังแก้ช่อง
  const [failedAttempts, setFailedAttempts] = useState(0);
  useEffect(() => {
    if (failedAttempts > 0) alertRef.current?.focus();
  }, [failedAttempts]);

  async function handleSave() {
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setSaveError("");
      setFieldErrors(errors);
      setFailedAttempts((n) => n + 1);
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
      setFailedAttempts((n) => n + 1);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-slate-600">กำลังโหลด...</p>;
  if (loadError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
        โหลดข้อมูลไม่สำเร็จ: {loadError}
      </div>
    );
  }

  const equipmentChanged =
    selectedIds.size !== originalIds.size || [...selectedIds].some((id) => !originalIds.has(id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">ตั้งค่าผู้ใช้</h1>
        <p className="text-sm text-slate-600">
          {savedProfile
            ? "แก้ไขข้อมูลส่วนตัวและอุปกรณ์ที่มี แล้วกดบันทึกท้ายหน้า"
            : "เริ่มต้นใช้งาน — กรอกข้อมูลให้ครบเพื่อให้ระบบจัดโปรแกรมให้"}
        </p>
      </div>

      <Section title="1. ข้อมูลส่วนตัว">
        {!savedProfile && (
          <p className="text-sm text-slate-600">
            ช่องที่มี <span className="text-red-600">*</span> ต้องกรอก
          </p>
        )}
        <ChoiceGroup
          id="fitness_level"
          label={FIELD_LABELS.fitness_level}
          options={FITNESS_LEVELS}
          value={form.fitness_level}
          onChange={(v) => setField("fitness_level", v)}
          required={!savedProfile}
          error={fieldErrors.fitness_level}
        />
        <ChoiceGroup
          id="primary_goal"
          label={FIELD_LABELS.primary_goal}
          options={GOALS}
          value={form.primary_goal}
          onChange={(v) => setField("primary_goal", v)}
          required={!savedProfile}
          error={fieldErrors.primary_goal}
        />
        <ChoiceGroup
          id="workout_location"
          label={FIELD_LABELS.workout_location}
          options={LOCATIONS}
          value={form.workout_location}
          onChange={(v) => setField("workout_location", v)}
          required={!savedProfile}
          error={fieldErrors.workout_location}
        />
        <ChoiceGroup
          id="days_per_week"
          label={FIELD_LABELS.days_per_week}
          options={DAY_OPTIONS.map((d) => ({ value: d, label: `${d} วัน` }))}
          value={form.days_per_week}
          onChange={(v) => setField("days_per_week", v)}
          required={!savedProfile}
          error={fieldErrors.days_per_week}
        />
        <ChoiceGroup
          id="minutes_per_session"
          label={`${FIELD_LABELS.minutes_per_session} (นาที)`}
          options={MINUTE_PRESETS.map((m) => ({ value: m, label: `${m} นาที` }))}
          value={Number(form.minutes_per_session)}
          onChange={(v) => setField("minutes_per_session", v)}
          required={!savedProfile}
          error={fieldErrors.minutes_per_session}
        >
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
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
              className={`min-h-11 w-24 rounded-lg border px-3 py-2 text-base ${FOCUS_RING} ${
                fieldErrors.minutes_per_session ? "border-red-500" : "border-slate-300"
              }`}
            />
            นาที
          </label>
        </ChoiceGroup>
      </Section>

      <Section title="2. อุปกรณ์ที่มี">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-700">ตั้งค่าเร็ว:</span>
          <button
            type="button"
            onClick={presetGym}
            className={`min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm transition-colors duration-150 hover:bg-slate-100 ${FOCUS_RING}`}
          >
            ยิม (เลือกทั้งหมด)
          </button>
          <button
            type="button"
            onClick={presetHome}
            className={`min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm transition-colors duration-150 hover:bg-slate-100 ${FOCUS_RING}`}
          >
            ที่บ้าน (Bodyweight)
          </button>
        </div>
        <p className="text-sm text-slate-600" aria-live="polite">
          เลือกแล้ว {selectedIds.size} จาก {equipment.length} ชิ้น
          {equipmentChanged && " · ยังไม่ได้บันทึก"}
        </p>

        <div
          id="equipment"
          tabIndex={-1}
          aria-describedby={fieldErrors.equipment ? "equipment-error" : undefined}
          className="space-y-5 outline-none"
        >
          {groups.map(([category, items]) => (
            <fieldset key={category}>
              <legend className="mb-2 text-sm font-semibold text-slate-700">{category}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {items.map((item) => {
                  const checked = selectedIds.has(item.equipment_id);
                  return (
                    <label
                      key={item.equipment_id}
                      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500 ${
                        checked
                          ? "border-indigo-300 bg-indigo-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEquipment(item.equipment_id)}
                        className="h-5 w-5 accent-indigo-600 focus-visible:outline-none"
                      />
                      <span className="text-sm">{item.equipment_name}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        {fieldErrors.equipment ? (
          <FieldError id="equipment-error" message={fieldErrors.equipment} />
        ) : selectedIds.size === 0 ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            ต้องเลือกอุปกรณ์อย่างน้อย 1 ชิ้น (ถ้าไม่มีอุปกรณ์ ให้เลือก Bodyweight)
          </p>
        ) : (
          eligibleCount !== null && (
            <p className="text-sm text-slate-600">
              อุปกรณ์ที่บันทึกไว้ล่าสุดเล่นได้ {eligibleCount} ท่า
              {eligibleCount === 0 && " — ยังไม่มีท่าที่เล่นได้ ต้องเลือกอุปกรณ์อย่างน้อย 1 ชิ้น"}
            </p>
          )
        )}
      </Section>

      {(saveError || Object.keys(fieldErrors).length > 0) && (
        <div
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          {saveError || (
            <>
              <p className="font-semibold">ยังบันทึกไม่ได้ — กรุณาแก้ {Object.keys(fieldErrors).length} รายการ:</p>
              <ul className="mt-1 list-disc pl-5">
                {Object.keys(fieldErrors).map((fieldId) => (
                  <li key={fieldId}>
                    <a
                      href={`#${fieldId}`}
                      onClick={(e) => {
                        e.preventDefault();
                        const target = document.getElementById(fieldId);
                        target?.scrollIntoView({ block: "center" });
                        target?.focus({ preventScroll: true });
                      }}
                      className="underline underline-offset-2"
                    >
                      {FIELD_LABELS[fieldId]}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className={`min-h-12 w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white transition-colors duration-150 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`}
      >
        {saving ? "กำลังบันทึก..." : "บันทึกและสร้างโปรแกรม"}
      </button>
    </div>
  );
}
