// สถานะแสดงเป็นข้อความเสมอ (ไม่ใช้สีอย่างเดียว)
const STATUS_STYLES = {
  ACTIVE: { label: "กำลังใช้", className: "bg-emerald-100 text-emerald-800" },
};

export default function ProgramStatusBadge({ status }) {
  if (!status) return null;
  const style = STATUS_STYLES[status.toUpperCase()] ?? {
    label: status,
    className: "bg-slate-100 text-slate-700",
  };
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.className}`}>
      {style.label}
    </span>
  );
}
