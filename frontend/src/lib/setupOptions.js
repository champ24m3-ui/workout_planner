// ตัวเลือกของคำถามตั้งค่า — ใช้ร่วมกันระหว่างหน้า Setup และหน้าตั้งค่า (แก้ทีละข้อ)
import { ArrowUpDown, Building2, Dumbbell, PersonStanding, Repeat, Sparkles } from "lucide-react";

export const THIS_YEAR = new Date().getFullYear();
export const BIRTH_YEAR_RANGE = { from: THIS_YEAR - 80, to: THIS_YEAR - 12 };

export const LEVELS = [
  { value: "Beginner", label: "มือใหม่", hint: "เพิ่งเริ่ม" },
  { value: "Novice", label: "เริ่มคล่อง", hint: "ทำท่าพื้นฐานได้" },
  { value: "Intermediate", label: "ระดับกลาง", hint: "เล่นสม่ำเสมอ ท่าถูกต้อง" },
  { value: "Advanced", label: "ขั้นสูง", hint: "ฝึกตามโปรแกรมจริงจัง" },
  { value: "Expert", label: "ผู้เชี่ยวชาญ", hint: "เทรนเนอร์ / นักกีฬา" },
];
export const LOCATIONS = [
  { value: "gym", label: "ยิม", hint: "เครื่อง ฟรีเวท ครบ", icon: Building2 },
  { value: "home_limited", label: "บ้าน มีอุปกรณ์", hint: "ดัมเบล ยางยืด ฯลฯ", icon: Dumbbell },
  { value: "home_none", label: "บ้าน ไม่มีอุปกรณ์", hint: "ใช้น้ำหนักตัว", icon: PersonStanding },
];
// อุปกรณ์ที่เลือกให้ก่อนตามสถานที่ (ผู้ใช้แก้ได้ในขั้นถัดไป)
export const LOCATION_PRESET = {
  gym: [1, 2, 3, 4, 5, 8, 9, 10, 17, 18],
  home_limited: [1, 2, 9],
  home_none: [1],
};
export const GOALS = [
  { value: "Build muscle", label: "เพิ่มกล้ามเนื้อ" },
  { value: "Lose fat", label: "ลดไขมัน" },
  { value: "Lose fat and build muscle", label: "ลดไขมัน + เพิ่มกล้าม" },
  { value: "Maintain weight", label: "คงน้ำหนัก" },
  { value: "General fitness", label: "สุขภาพทั่วไป" },
];
export const FOCUS = [
  { value: "Chest", label: "อก" },
  { value: "Back", label: "หลัง" },
  { value: "Shoulders", label: "ไหล่" },
  { value: "Biceps", label: "หน้าแขน" },
  { value: "Triceps", label: "หลังแขน" },
  { value: "Legs", label: "ขา" },
  { value: "Core", label: "หน้าท้อง" },
];
export const MINUTES = [
  { value: 30, label: "30 นาที" },
  { value: 45, label: "45 นาที" },
  { value: 60, label: "1 ชั่วโมง", badge: "แนะนำ" },
  { value: 90, label: "1 ชั่วโมงครึ่ง" },
  { value: 120, label: "2 ชั่วโมง" },
];
export const STYLES = [
  { value: "auto", label: "ให้ระบบเลือก", badge: "แนะนำ", icon: Sparkles, minDays: 1 },
  { value: "full_body", label: "ทั้งตัวทุกครั้ง", icon: PersonStanding, minDays: 1 },
  { value: "upper_lower", label: "บน / ล่าง", icon: ArrowUpDown, minDays: 2 },
  { value: "push_pull_legs", label: "ดัน / ดึง / ขา", icon: Repeat, minDays: 3 },
];
