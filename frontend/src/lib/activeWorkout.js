// workout ที่กำลังฝึกอยู่ (ยังไม่กด "เสร็จ") ของบัญชีที่ login อยู่ → แถบลอยทุกหน้า + กลับไป log ต่อ
// เก็บใน localStorage แยกตาม user_id (สลับบัญชีแล้วไม่ปนกัน)
// { sessionId, programId, day, title, startTime, skipped: [program_exercise_id], added: [exercise_id] }
// session จริงอยู่ใน DB อยู่แล้ว (end_time = null) ที่นี่จำแค่ว่าอันไหน + ท่าที่ข้าม/เพิ่ม (ยังไม่มี set)
import { useEffect, useState } from "react";
import { getSession } from "./auth";

const EVENT = "wrkt-active-workout";
const key = () => `wrkt.active.${getSession()?.user_id ?? "anon"}`;

export function getActiveWorkout() {
  try {
    return JSON.parse(localStorage.getItem(key()));
  } catch {
    return null;
  }
}

function emit() {
  window.dispatchEvent(new Event(EVENT));
}

export function saveActiveWorkout(workout) {
  localStorage.setItem(key(), JSON.stringify(workout));
  emit();
}

// แก้บางช่องของ workout ที่กำลังฝึก (เฉพาะถ้าเป็น session เดียวกัน)
export function updateActiveWorkout(sessionId, changes) {
  const current = getActiveWorkout();
  if (current?.sessionId === sessionId) saveActiveWorkout({ ...current, ...changes });
}

// ลบเมื่อจบ/ทิ้ง หรือ session นั้นไม่มีแล้ว (ส่ง sessionId มาเพื่อไม่ลบ workout อื่นโดยไม่ตั้งใจ)
export function clearActiveWorkout(sessionId) {
  if (sessionId === undefined || getActiveWorkout()?.sessionId === sessionId) {
    localStorage.removeItem(key());
    emit();
  }
}

export const workoutUrl = (w) => `/logger?programId=${w.programId}&day=${w.day}&sessionId=${w.sessionId}`;

// ให้ component render ใหม่เมื่อ workout เปลี่ยน (ทั้งแท็บนี้และแท็บอื่น)
export function useActiveWorkout() {
  const [workout, setWorkout] = useState(getActiveWorkout);
  useEffect(() => {
    const update = () => setWorkout(getActiveWorkout());
    window.addEventListener(EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return workout;
}
