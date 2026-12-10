import { api } from "./client";

// ท่าที่ชอบ / ไม่เอา (FRONTEND_SHARED §5 "Preferences")
// → [{ exercise_id, exercise_name, muscle_group, equipment_id, preference_type }] ท่าที่ไม่ได้ตั้ง = ไม่อยู่ในรายการ
export const getPreferences = () => api("/preferences");

// type: "favorite" | "excluded" · ตั้งซ้ำ = สลับค่า
export const setPreference = (exerciseId, type) =>
  api(`/preferences/${exerciseId}`, { method: "PUT", body: { preference_type: type } });

// กลับเป็นปกติ → 204
export const clearPreference = (exerciseId) => api(`/preferences/${exerciseId}`, { method: "DELETE" });
