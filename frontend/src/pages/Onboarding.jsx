import { useEffect, useMemo, useState } from "react";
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

function ChoiceGroup({ label, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-slate-700">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`min-h-11 rounded-lg border px-4 py-2 text-sm font-medium ${
                selected
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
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

  const setField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const toggleEquipment = (id) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // ปุ่มตั้งค่าเร็ว: ติ๊กบนหน้าจอเท่านั้น ยังไม่บันทึก
  const presetGym = () => setSelectedIds(new Set(equipment.map((item) => item.equipment_id)));
  const presetHome = () =>
    setSelectedIds(
      new Set(
        equipment
          .filter((item) => item.equipment_name.toLowerCase() === "bodyweight")
          .map((item) => item.equipment_id),
      ),
    );

  function validate() {
    const minutes = form.minutes_per_session;
    if (minutes !== "" && (!Number.isInteger(Number(minutes)) || Number(minutes) <= 0)) {
      return "เวลาต่อครั้งต้องเป็นจำนวนนาทีเต็มที่มากกว่า 0";
    }
    if (!savedProfile) {
      const missing = PROFILE_FIELDS.filter(
        (field) => toPayloadValue(field, form[field]) === null,
      );
      if (missing.length > 0) return "กรุณากรอกข้อมูลส่วนตัวให้ครบทุกช่อง";
    }
    if (selectedIds.size === 0) return "กรุณาเลือกอุปกรณ์อย่างน้อย 1 ชิ้น";
    return "";
  }

  async function handleSave() {
    const problem = validate();
    if (problem) {
      setSaveError(problem);
      return;
    }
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
        <ChoiceGroup
          label="ระดับประสบการณ์"
          options={FITNESS_LEVELS}
          value={form.fitness_level}
          onChange={(v) => setField("fitness_level", v)}
        />
        <ChoiceGroup
          label="เป้าหมายหลัก"
          options={GOALS}
          value={form.primary_goal}
          onChange={(v) => setField("primary_goal", v)}
        />
        <ChoiceGroup
          label="สถานที่ออกกำลังกาย"
          options={LOCATIONS}
          value={form.workout_location}
          onChange={(v) => setField("workout_location", v)}
        />
        <ChoiceGroup
          label="จำนวนวันต่อสัปดาห์"
          options={DAY_OPTIONS.map((d) => ({ value: d, label: `${d} วัน` }))}
          value={form.days_per_week}
          onChange={(v) => setField("days_per_week", v)}
        />
        <div>
          <ChoiceGroup
            label="เวลาต่อครั้ง (นาที)"
            options={MINUTE_PRESETS.map((m) => ({ value: m, label: `${m} นาที` }))}
            value={Number(form.minutes_per_session)}
            onChange={(v) => setField("minutes_per_session", v)}
          />
          <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
            หรือพิมพ์เอง
            <input
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={form.minutes_per_session}
              onChange={(e) => setField("minutes_per_session", e.target.value)}
              className="w-24 rounded-lg border border-slate-300 px-3 py-2"
            />
            นาที
          </label>
        </div>
      </Section>

      <Section title="2. อุปกรณ์ที่มี">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-700">ตั้งค่าเร็ว:</span>
          <button
            type="button"
            onClick={presetGym}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-100"
          >
            ยิม (เลือกทั้งหมด)
          </button>
          <button
            type="button"
            onClick={presetHome}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-100"
          >
            ที่บ้าน (Bodyweight)
          </button>
        </div>
        <p className="text-sm text-slate-600">
          เลือกแล้ว {selectedIds.size} จาก {equipment.length} ชิ้น
          {equipmentChanged && " · ยังไม่ได้บันทึก"}
        </p>

        {groups.map(([category, items]) => (
          <fieldset key={category}>
            <legend className="mb-2 text-sm font-semibold text-slate-700">{category}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {items.map((item) => (
                <label
                  key={item.equipment_id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(item.equipment_id)}
                    onChange={() => toggleEquipment(item.equipment_id)}
                    className="h-5 w-5 accent-indigo-600"
                  />
                  <span className="text-sm">{item.equipment_name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        {selectedIds.size === 0 ? (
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

      {saveError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {saveError}
        </div>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="min-h-12 w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {saving ? "กำลังบันทึก..." : "บันทึกและสร้างโปรแกรม"}
      </button>
    </div>
  );
}
