import { api } from "./client";

// น้ำหนักตัว: ทุกครั้งเป็นแถวใหม่ (ไม่ทับของเดิม) · weight_kg ใน response เป็น string
export const listWeights = () => api("/body-measurements");

export const addWeight = (weightKg) =>
  api("/body-measurements", { method: "POST", body: { weight_kg: weightKg } });
