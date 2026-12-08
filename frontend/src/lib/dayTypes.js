// ประเภทวันของโปรแกรม (ตาราง day_type ใน docs/team/FRONTEND_SHARED.md ข้อ 7)
export const DAY_TYPES = [
  { value: "full_body", programType: "Full", label: "ทั้งตัว" },
  { value: "upper", programType: "Upper", label: "ส่วนบน" },
  { value: "lower", programType: "Lower", label: "ส่วนล่าง" },
  { value: "push", programType: "Push", label: "ดัน" },
  { value: "pull", programType: "Pull", label: "ดึง" },
  { value: "legs", programType: "Legs", label: "ขา" },
];

const BY_PROGRAM_TYPE = new Map(DAY_TYPES.map((d) => [d.programType.toLowerCase(), d]));
const BY_VALUE = new Map(DAY_TYPES.map((d) => [d.value, d]));

// day_type ("upper") → "ส่วนบน"
export const dayTypeLabel = (value) => BY_VALUE.get(value)?.label ?? value;

// program_type ของโปรแกรมที่ generate ("Lower/Upper/Lower") → ["ส่วนล่าง", "ส่วนบน", "ส่วนล่าง"]
// คืน null ถ้าไม่ใช่รูปแบบนี้ (เช่นโปรแกรมที่สร้างเอง "Full Body") หรือจำนวนวันไม่ตรง
export function programDayLabels(programType, dayCount) {
  if (!programType) return null;
  const parts = programType.split("/").map((p) => BY_PROGRAM_TYPE.get(p.trim().toLowerCase()));
  if (parts.some((p) => !p)) return null;
  if (dayCount !== undefined && parts.length !== dayCount) return null;
  return parts.map((p) => p.label);
}
