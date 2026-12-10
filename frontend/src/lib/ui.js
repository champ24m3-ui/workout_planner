// class ที่ใช้ซ้ำทั้งแอป (สีจากธีมใน index.css เท่านั้น)
export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

const BTN = `inline-flex min-h-12 items-center justify-center gap-2 rounded-sm px-5 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

export const BTN_PRIMARY = `${BTN} bg-brand text-on-brand hover:bg-brand-hover`;
export const BTN_SECONDARY = `${BTN} border border-line-strong bg-surface text-fg hover:bg-surface-2`;
// ปุ่มยืนยันสิ่งที่ลบ/ทิ้ง (ไม่ต่อท้าย BTN_SECONDARY เพราะ text-fg จะชนะ text-danger)
export const BTN_DANGER = `${BTN} border border-danger bg-surface text-danger hover:bg-danger-bg`;
export const BTN_GHOST = `${BTN} text-muted hover:bg-surface hover:text-fg`;
export const BTN_ICON = `inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg disabled:opacity-50 ${FOCUS_RING}`;

export const INPUT = `min-h-12 w-full rounded-sm border border-line-strong bg-surface px-4 text-base text-fg placeholder:text-subtle disabled:opacity-60 ${FOCUS_RING}`;
