import { api } from "./client";

export const getPrograms = () => api("/programs");

export const getProgram = (programId) => api(`/programs/${programId}`);

export const createProgram = (program) => api("/programs", { method: "POST", body: program });

// สร้างร่างโปรแกรม (ไม่บันทึก): { split } หรือ { days: ["upper", ...] }
export const previewProgram = (options = {}) =>
  api("/programs/generate/preview", { method: "POST", body: options });
