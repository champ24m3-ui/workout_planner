import { api } from "./client";

export const getPrograms = () => api("/programs");

export const getProgram = (programId) => api(`/programs/${programId}`);

export const createProgram = (program) => api("/programs", { method: "POST", body: program });

// สร้างร่างโปรแกรม (ไม่บันทึก): { split } หรือ { days: ["upper", ...] }
export const previewProgram = (options = {}) =>
  api("/programs/generate/preview", { method: "POST", body: options });

// แก้โปรแกรมที่บันทึกแล้ว (FRONTEND_SHARED §7 แบบ 2) — ตอบโปรแกรมทั้งก้อน ใช้แทน state ได้เลย
// body: { exercise_id, day_order, target_sets, rep_min, rep_max, target_weight, target_rpe, target_rest_seconds }
// ห้ามส่ง exercise_order (422) backend ต่อท้ายวันนั้นให้เอง → 201
export const addProgramExercise = (programId, body) =>
  api(`/programs/${programId}/exercises`, { method: "POST", body });

// 200 โปรแกรมทั้งก้อน · 409 = ท่าสุดท้ายของโปรแกรม (ให้ลบทั้งโปรแกรมแทน)
export const removeProgramExercise = (programId, programExerciseId) =>
  api(`/programs/${programId}/exercises/${programExerciseId}`, { method: "DELETE" });

// แนะนำน้ำหนักจาก workout ที่จบแล้วครั้งล่าสุด (FRONTEND_SHARED §7) → [{ program_exercise_id, suggested_weight, change_percent, reason, ... }]
// ท่าที่ไม่มีประวัติพร้อมน้ำหนักจะไม่อยู่ในรายการ
export const getSuggestions = (programId) => api(`/programs/${programId}/suggestions`);

// 204 · session/set ที่เคยบันทึกยังอยู่ (program_id กลายเป็น null)
export const deleteProgram = (programId) => api(`/programs/${programId}?confirm=true`, { method: "DELETE" });
