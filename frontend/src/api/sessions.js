import { api } from "./client";

// Session & set log API (ดู docs/team/FRONTEND_SHARED.md ข้อ 5)
// body ส่งตัวเลขเป็น JSON number เสมอ; DELETE ได้ 204 → api() คืน null

export const listSessions = () => api("/sessions");

export const getSession = (id) => api(`/sessions/${id}`);

export const createSession = (body) => api("/sessions", { method: "POST", body });

export const addSets = (id, sets) => api(`/sessions/${id}/sets`, { method: "POST", body: { sets } });

export const patchSession = (id, changes) => api(`/sessions/${id}`, { method: "PATCH", body: changes });

export const patchSet = (id, setId, changes) =>
  api(`/sessions/${id}/sets/${setId}`, { method: "PATCH", body: changes });

export const deleteSet = (id, setId) => api(`/sessions/${id}/sets/${setId}`, { method: "DELETE" });

// ลบทั้ง session ถาวร — เรียกหลังผู้ใช้กดยืนยันใน dialog เท่านั้น
export const deleteSession = (id) => api(`/sessions/${id}?confirm=true`, { method: "DELETE" });
