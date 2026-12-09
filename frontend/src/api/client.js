export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const UNREACHABLE = "เชื่อมต่อ backend ไม่ได้ — ตรวจว่ารัน backend อยู่ที่พอร์ต 8000";

function describe(detail) {
  if (!detail) return "เกิดข้อผิดพลาด";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((e) => `${(e.loc || []).join(".")}: ${e.msg}`).join("; ");
  }
  return detail.message || JSON.stringify(detail);
}

export async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, UNREACHABLE);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  // ตอน backend ปิดอยู่ Vite proxy ตอบ 5xx ที่ไม่มี JSON แทนการต่อไม่ติด
  if (res.status >= 500 && data === null) throw new ApiError(res.status, UNREACHABLE);
  if (!res.ok) throw new ApiError(res.status, describe(data?.detail));
  return data;
}
