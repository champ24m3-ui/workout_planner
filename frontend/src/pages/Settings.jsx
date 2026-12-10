// ตั้งค่า: ข้อมูลของฉัน · บันทึกน้ำหนัก · ตั้งค่าใหม่ · ออกจากระบบ
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, LoaderCircle, LogOut, Plus } from "lucide-react";
import { getProfile, patchProfile } from "../api/profile";
import { getEquipment, getUserEquipment, patchUserEquipment } from "../api/equipment";
import { addWeight, listWeights } from "../api/body";
import { clearSession, getSession } from "../lib/auth";
import { formatDate, toNumber } from "../lib/format";
import { focusLabel, LEVEL_LABELS, LOCATION_LABELS } from "../lib/labels";
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING, INPUT } from "../lib/ui";
import { BIRTH_YEAR_RANGE, GOALS, LEVELS, MINUTES } from "../lib/setupOptions";
import { ErrorBox, Spinner } from "../components/Feedback";
import WeightChart from "../components/WeightChart";
import ConfirmDialog from "../components/ConfirmDialog";
import EditSheet from "../components/settings/EditSheet";
import { ChipGroup, ChoiceList, NumberGrid, Ruler, YearPicker } from "../components/setup/Controls";

const PLACES = [
  { value: "Gym", label: "ยิม" },
  { value: "Home", label: "บ้าน" },
];
const SHEET_TITLES = {
  level: "ระดับ",
  goal: "เป้าหมาย",
  schedule: "ตาราง",
  place: "สถานที่ / อุปกรณ์",
  body: "ส่วนสูง / ปีเกิด",
};
// เปลี่ยนสามค่านี้แล้วตารางฝึกเดิมไม่ตรง → ถามว่าจะสร้างใหม่ไหม
const PROGRAM_FIELDS = ["primary_goal", "days_per_week", "minutes_per_session"];

function Row({ label, value, onEdit }) {
  return (
    <button
      type="button"
      onClick={onEdit}
      className={`flex min-h-12 w-full items-center justify-between gap-4 py-3 text-left hover:bg-surface ${FOCUS_RING}`}
    >
      <span className="text-muted">{label}</span>
      <span className="ml-auto text-right font-medium">{value ?? "-"}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
    </button>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const session = getSession();
  const [data, setData] = useState(null); // { profile, equipment, weights } | { error }
  const [weight, setWeight] = useState("");
  const [saving, setSaving] = useState(false);
  const [weightError, setWeightError] = useState("");
  const [editing, setEditing] = useState(null); // คีย์ของ SHEET_TITLES
  const [draft, setDraft] = useState({});
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const regenRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getProfile().catch((err) => (err.status === 404 ? null : Promise.reject(err))),
      getUserEquipment(),
      listWeights().catch(() => []),
      getEquipment(),
    ])
      .then(([profile, equipment, weights, equipmentList]) => !cancelled && setData({ profile, equipment, weights, equipmentList, year: new Date().getFullYear() }))
      .catch((err) => !cancelled && setData({ error: err.message }));
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveWeight(event) {
    event.preventDefault();
    const n = Number(weight);
    if (!/^\d{2,3}(\.\d)?$/.test(weight.trim()) || n < 20 || n > 400) return setWeightError("20–400 kg");
    setSaving(true);
    setWeightError("");
    try {
      const row = await addWeight(n);
      setData((prev) => ({ ...prev, weights: [row, ...prev.weights] }));
      setWeight("");
    } catch (err) {
      setWeightError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function openEdit(key) {
    const p = data.profile;
    setDraft({
      fitness_level: p.fitness_level,
      primary_goal: p.primary_goal,
      days_per_week: p.days_per_week,
      minutes_per_session: p.minutes_per_session,
      workout_location: p.workout_location,
      equipment: data.equipment.map((e) => e.equipment_id),
      height: Math.round(toNumber(p.height_cm) ?? 170),
      birthYear: p.birth_date ? Number(p.birth_date.slice(0, 4)) : 2000,
    });
    setEditError("");
    setEditing(key);
  }

  // ค่าที่ส่งมาเป็นได้ทั้งค่าใหม่และฟังก์ชัน (prev) => ค่าใหม่ (ปุ่ม −/+ ของ Ruler)
  const setField = (key) => (v) => setDraft((prev) => ({ ...prev, [key]: typeof v === "function" ? v(prev[key]) : v }));

  async function saveEdit() {
    const p = data.profile;
    const owned = data.equipment.map((e) => e.equipment_id);
    const fields = {
      level: ["fitness_level"],
      goal: ["primary_goal"],
      schedule: ["days_per_week", "minutes_per_session"],
      place: ["workout_location"],
      body: [],
    }[editing];
    const changes = {};
    for (const f of fields) if (draft[f] !== p[f]) changes[f] = draft[f];
    if (editing === "body") {
      if (draft.height !== toNumber(p.height_cm)) changes.height_cm = draft.height;
      const birth = p.birth_date ? `${draft.birthYear}${p.birth_date.slice(4)}` : `${draft.birthYear}-01-01`;
      if (birth !== p.birth_date) changes.birth_date = birth;
    }
    const add = editing === "place" ? draft.equipment.filter((id) => !owned.includes(id)) : [];
    const remove = editing === "place" ? owned.filter((id) => !draft.equipment.includes(id)) : [];

    setEditSaving(true);
    setEditError("");
    try {
      const profile = Object.keys(changes).length ? await patchProfile(changes) : p;
      const equipment = add.length || remove.length ? await patchUserEquipment({ add, remove }) : data.equipment;
      setData((prev) => ({ ...prev, profile, equipment }));
      setEditing(null);
      if (PROGRAM_FIELDS.some((f) => f in changes)) regenRef.current?.showModal();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setEditSaving(false);
    }
  }

  function newProgram() {
    regenRef.current?.close();
    sessionStorage.removeItem("wrkt.setup");
    navigate("/programs/new");
  }

  function redoSetup() {
    sessionStorage.removeItem("wrkt.setup");
    navigate("/setup");
  }

  function logout() {
    clearSession();
    navigate("/login", { replace: true });
  }

  const heading = (
    <h1>
      <span className="block font-display text-6xl leading-[0.9]">SETTINGS</span>
      <span className="mt-1 block text-lg font-bold">ตั้งค่า</span>
    </h1>
  );

  if (!data) return <div className="space-y-5">{heading}<Spinner /></div>;
  if (data.error) return <div className="space-y-5">{heading}<ErrorBox>{data.error}</ErrorBox></div>;

  const p = data.profile;
  const latest = data.weights[0];
  const age = p?.birth_date ? data.year - Number(p.birth_date.slice(0, 4)) : null;

  return (
    <div className="space-y-8">
      {heading}

      <section>
        <p className="font-display text-4xl leading-none">{p?.name ?? "-"}</p>
        <p className="mt-1 text-sm text-muted">
          บัญชี {session?.username}
        </p>
        {p && (
          <div className="mt-4 divide-y divide-line border-y border-line">
            <Row label="ระดับ" value={LEVEL_LABELS[p.fitness_level] ?? p.fitness_level} onEdit={() => openEdit("level")} />
            <Row label="เป้าหมาย" value={focusLabel(p.primary_goal)} onEdit={() => openEdit("goal")} />
            <Row label="ตาราง" value={`${p.days_per_week} วัน × ${p.minutes_per_session} นาที`} onEdit={() => openEdit("schedule")} />
            <Row label="สถานที่" value={`${LOCATION_LABELS[p.workout_location] ?? p.workout_location} · อุปกรณ์ ${data.equipment.length} ชิ้น`} onEdit={() => openEdit("place")} />
            <Row label="ส่วนสูง / อายุ" value={`${toNumber(p.height_cm) ?? "-"} cm · ${age ?? "-"} ปี`} onEdit={() => openEdit("body")} />
            <Row label="ท่าที่ชอบ / ไม่เอา" value="" onEdit={() => navigate("/settings/exercises")} />
          </div>
        )}
        <button type="button" onClick={redoSetup} className={`mt-3 flex min-h-12 w-full items-center justify-between text-brand hover:text-brand-hover ${FOCUS_RING}`}>
          ตั้งค่าใหม่ทั้งหมด
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">น้ำหนักตัว</h2>
          {latest && (
            <p className="text-sm text-muted">
              ล่าสุด <span className="font-display text-xl text-fg">{toNumber(latest.weight_kg)}</span> kg ·{" "}
              {formatDate(latest.measured_at)}
            </p>
          )}
        </div>
        <form onSubmit={saveWeight} noValidate className="flex gap-2">
          <input
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="kg วันนี้"
            aria-label="น้ำหนักวันนี้ kg"
            className={`${INPUT} font-display text-2xl`}
          />
          <button type="submit" disabled={saving || !weight} className={`${BTN_PRIMARY} shrink-0`}>
            {saving ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Plus className="h-5 w-5" aria-hidden="true" />}
            บันทึก
          </button>
        </form>
        <ErrorBox>{weightError}</ErrorBox>
        <WeightChart weights={data.weights} />
      </section>

      <button type="button" onClick={logout} className={`${BTN_SECONDARY} w-full`}>
        <LogOut className="h-5 w-5" aria-hidden="true" />
        ออกจากระบบ
      </button>

      <EditSheet
        open={editing !== null}
        title={SHEET_TITLES[editing] ?? ""}
        onClose={() => !editSaving && setEditing(null)}
        onSave={saveEdit}
        saving={editSaving}
        disabled={editing === "place" && !draft.equipment?.length}
        error={editError}
      >
        {editing === "level" && (
          <ChoiceList name="ระดับ" value={draft.fitness_level} onPick={setField("fitness_level")} options={LEVELS} />
        )}
        {editing === "goal" && (
          <ChoiceList name="เป้าหมาย" value={draft.primary_goal} onPick={setField("primary_goal")} options={GOALS} />
        )}
        {editing === "schedule" && (
          <>
            <NumberGrid name="วันต่อสัปดาห์" unit="วัน" values={[1, 2, 3, 4, 5, 6, 7]} value={draft.days_per_week} onPick={setField("days_per_week")} />
            <div>
              <h3 className="mb-3 font-bold">ครั้งละนานแค่ไหน</h3>
              <ChoiceList name="เวลาต่อครั้ง" value={draft.minutes_per_session} onPick={setField("minutes_per_session")} options={MINUTES} />
            </div>
          </>
        )}
        {editing === "place" && (
          <>
            <ChoiceList name="สถานที่" value={draft.workout_location} onPick={setField("workout_location")} options={PLACES} />
            <div>
              <h3 className="mb-3 font-bold">อุปกรณ์ที่มี</h3>
              <ChipGroup
                name="อุปกรณ์"
                values={draft.equipment}
                onChange={setField("equipment")}
                options={data.equipmentList.map((e) => ({ value: e.equipment_id, label: e.equipment_name }))}
              />
            </div>
          </>
        )}
        {editing === "body" && (
          <>
            <Ruler value={draft.height} onChange={setField("height")} min={120} max={220} step={1} unit="cm" label="ส่วนสูง" />
            <div>
              <h3 className="mb-3 font-bold">ปีเกิด</h3>
              <YearPicker value={draft.birthYear} onChange={setField("birthYear")} from={BIRTH_YEAR_RANGE.from} to={BIRTH_YEAR_RANGE.to} />
            </div>
          </>
        )}
      </EditSheet>

      <ConfirmDialog
        dialogRef={regenRef}
        title="สร้างตารางฝึกใหม่ไหม?"
        body="ตารางฝึกเดิมยังเป็นแบบเก่า สร้างใหม่ให้ตรงกับข้อมูลที่แก้ได้เลย"
        cancelLabel="ไว้ทีหลัง"
        confirmLabel="สร้างใหม่"
        onConfirm={newProgram}
      />
    </div>
  );
}
