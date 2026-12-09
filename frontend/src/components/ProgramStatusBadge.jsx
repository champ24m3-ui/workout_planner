// สถานะแสดงเป็นข้อความเสมอ (ไม่ใช้สีอย่างเดียว)
const STATUS_STYLES = {
  ACTIVE: { label: "กำลังใช้", className: "border border-done text-done-soft" },
};

export default function ProgramStatusBadge({ status }) {
  if (!status) return null;
  const style = STATUS_STYLES[status.toUpperCase()] ?? {
    label: status,
    className: "bg-surface-2 text-muted",
  };
  return (
    <span className={`shrink-0 px-2 py-0.5 text-xs font-medium ${style.className}`}>
      {style.label}
    </span>
  );
}
