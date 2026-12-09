const pad = (n) => String(n).padStart(2, "0");

// วันที่/เวลาท้องถิ่น (ห้ามใช้ toISOString() เพราะได้เวลา UTC)
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const localDateTime = (d = new Date()) =>
  `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// แปลงค่าทศนิยมที่ backend ส่งเป็น string ("72.50") เป็นตัวเลข; null/"" คงเป็น null
export const toNumber = (value) =>
  value === null || value === undefined || value === "" ? null : Number(value);

// วินาที → "1 นาที 30 วินาที"
export function formatRest(seconds) {
  if (seconds === null || seconds === undefined) return "-";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s} วินาที`;
  return s === 0 ? `${m} นาที` : `${m} นาที ${s} วินาที`;
}

// "2026-12-08" → "8 ธ.ค. 2569" (ปฏิทินไทย)
export function formatDate(value) {
  if (!value) return "-";
  const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
