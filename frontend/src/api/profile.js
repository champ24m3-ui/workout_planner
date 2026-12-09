import { api } from "./client";

export const getProfile = () => api("/profile");

// ส่งเฉพาะ field ที่เปลี่ยน (ถ้ายังไม่มี profile ต้องส่งครบ 5 field)
export const patchProfile = (changes) => api("/profile", { method: "PATCH", body: changes });
