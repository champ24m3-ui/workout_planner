// helper ของ Logger / History (คนที่ 3)
import { formatRest, toNumber } from "./format";

// ---------- ฟอร์มกรอก set ----------
// ค่าในฟอร์มเป็น string ทั้งหมด แล้วแปลงเป็น number ตอนส่ง (ห้ามส่ง string → 422)

export const SET_KEYS = ["actual_weight", "actual_reps", "rpe", "rir", "actual_rest_seconds"];

export const emptySetForm = (prefill = {}) => ({
  actual_weight: "",
  actual_reps: "",
  rpe: "",
  rir: "",
  actual_rest_seconds: "",
  ...prefill,
});

const asText = (value) => {
  const n = toNumber(value);
  return n === null ? "" : String(n);
};

// set จาก backend ("12.50", 10, "8.0") → ค่าในฟอร์ม ("12.5", "10", "8")
export const formFromSet = (set) =>
  Object.fromEntries(SET_KEYS.map((key) => [key, asText(set[key])]));

// ตรวจและแปลงค่าในฟอร์ม → { values, error }  ช่องว่าง = null (ไม่ใช่ 0)
export function parseSetForm(form) {
  const text = (key) => String(form[key] ?? "").trim();
  const values = {};

  const weight = text("actual_weight");
  if (weight === "") values.actual_weight = null;
  else if (!/^\d{1,3}(\.\d{1,2})?$/.test(weight))
    return { error: "น้ำหนักต้องเป็นตัวเลข 0–999.99 kg (ทศนิยมไม่เกิน 2 ตำแหน่ง) หรือเว้นว่าง" };
  else values.actual_weight = Number(weight);

  const reps = text("actual_reps");
  if (!/^\d{1,4}$/.test(reps)) return { error: "กรอกจำนวน reps เป็นจำนวนเต็ม 0 ขึ้นไป" };
  values.actual_reps = Number(reps);

  const rpe = text("rpe");
  if (rpe === "") values.rpe = null;
  else {
    const n = Number(rpe);
    if (!/^\d{1,2}(\.\d)?$/.test(rpe) || n < 1 || n > 10 || !Number.isInteger(n * 2))
      return { error: "RPE ต้องเป็น 1–10 ทีละ 0.5 หรือเว้นว่าง" };
    values.rpe = n;
  }

  const rir = text("rir");
  if (rir === "") values.rir = null;
  else if (!/^\d$/.test(rir) || Number(rir) > 5) return { error: "RIR ต้องเป็นจำนวนเต็ม 0–5 หรือเว้นว่าง" };
  else values.rir = Number(rir);

  const rest = text("actual_rest_seconds");
  if (rest === "") values.actual_rest_seconds = null;
  else if (!/^\d{1,4}$/.test(rest)) return { error: "เวลาพักต้องเป็นจำนวนวินาที (จำนวนเต็ม) หรือเว้นว่าง" };
  else values.actual_rest_seconds = Number(rest);

  return { values, error: null };
}

// สร้าง set ใหม่: ไม่ส่ง field ที่ว่าง
export const createPayload = (values) =>
  Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null));

// แก้ set: ส่งเฉพาะ field ที่เปลี่ยน (ช่องที่ลบค่าออก → null)
export const patchPayload = (values, original) =>
  Object.fromEntries(Object.entries(values).filter(([key, v]) => v !== toNumber(original[key])));

// เลข set ถัดไป = เลขสูงสุดที่มี + 1 (ห้ามใช้จำนวน set + 1: ถ้าเคยลบ set กลาง ๆ จะได้เลขซ้ำ → 409)
export const nextSetNumber = (sets) => Math.max(0, ...sets.map((s) => s.set_number)) + 1;

// ---------- การแสดงผล ----------

const numberText = (n) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 });

export const formatKg = (value) => {
  const n = toNumber(value);
  return n === null ? null : `${numberText(n)} KG`;
};

// "RPE 8 · RIR 2 · พัก 1 นาที 30 วินาที"
export function setDetailText(set) {
  const rpe = toNumber(set.rpe);
  return [
    rpe !== null ? `RPE ${rpe}` : null,
    set.rir !== null && set.rir !== undefined ? `RIR ${set.rir}` : null,
    set.actual_rest_seconds !== null && set.actual_rest_seconds !== undefined
      ? `พัก ${formatRest(set.actual_rest_seconds)}`
      : null,
    set.completed === false ? "ทำไม่สำเร็จ" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// "2026-12-08T18:05:00" → Date ท้องถิ่น (ไม่แปลงเขตเวลา)
export function parseLocalDateTime(value) {
  if (!value) return null;
  const [date, time = "00:00:00"] = String(value).split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi, s] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, mi, s || 0);
}

// "18:05"
export function formatClock(value) {
  const d = parseLocalDateTime(value);
  if (!d) return null;
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// ระยะเวลาเป็นนาที (ต้องมีทั้ง start และ end ไม่เดาค่าที่ไม่มี)
export function durationMinutes(start, end) {
  const a = parseLocalDateTime(start);
  const b = parseLocalDateTime(end);
  if (!a || !b) return null;
  return Math.max(0, Math.round((b - a) / 60000));
}

// "18:00–18:52 · 52 นาที" / "เริ่ม 18:00 · ยังไม่ได้บันทึกเวลาจบ"
export function sessionTimeText(session) {
  const start = formatClock(session.start_time);
  const end = formatClock(session.end_time);
  const minutes = durationMinutes(session.start_time, session.end_time);
  if (start && end) return `${start}–${end} · ${minutes} นาที`;
  if (start) return `เริ่ม ${start} · ยังไม่ได้บันทึกเวลาจบ`;
  if (end) return `จบ ${end}`;
  return "ไม่ได้บันทึกเวลา";
}

// จัดกลุ่ม set ตามท่า เรียงตามลำดับที่บันทึกครั้งแรก
// ท่าตามโปรแกรมใช้ program_exercise_id, ท่านอกโปรแกรมใช้ exercise_id
export function groupSets(sets) {
  const groups = new Map();
  for (const set of [...sets].sort((a, b) => a.set_log_id - b.set_log_id)) {
    const key = set.program_exercise_id !== null ? `pe-${set.program_exercise_id}` : `ex-${set.exercise_id}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        exerciseId: set.exercise_id,
        programExerciseId: set.program_exercise_id,
        sets: [],
      });
    }
    groups.get(key).sets.push(set);
  }
  return [...groups.values()];
}

// volume = Σ(น้ำหนัก × reps) เฉพาะ set ที่มีน้ำหนัก (ไม่รวม bodyweight) — แสดงผลเท่านั้น
export function sessionVolume(sets) {
  let total = 0;
  let counted = 0;
  for (const set of sets) {
    const w = toNumber(set.actual_weight);
    if (w === null) continue;
    total += w * set.actual_reps;
    counted += 1;
  }
  return { total: Math.round(total * 100) / 100, counted, text: numberText(Math.round(total * 100) / 100) };
}
