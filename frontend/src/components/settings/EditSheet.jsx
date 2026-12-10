// แผ่นแก้ไขข้อมูลทีละเรื่อง (เลื่อนขึ้นจากด้านล่าง) — เนื้อหาส่งมาเป็น children
import { useEffect, useRef } from "react";
import { LoaderCircle, X } from "lucide-react";
import { BTN_PRIMARY, FOCUS_RING } from "../../lib/ui";
import { ErrorBox } from "../Feedback";

export default function EditSheet({ open, title, onClose, onSave, saving = false, disabled = false, error = "", children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => saving && e.preventDefault()}
      aria-label={title}
      className="m-0 mt-auto max-h-[90dvh] w-full max-w-none rounded-t-lg border-t border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/80 sm:mx-auto sm:max-w-md"
    >
      {open && (
        <div className="flex max-h-[90dvh] flex-col">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="text-2xl font-bold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="ปิด"
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 ${FOCUS_RING}`}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 space-y-6 overflow-y-auto px-5 pt-5 pb-2">{children}</div>
          <div className="space-y-3 px-5 pt-3 pb-5">
            <ErrorBox>{error}</ErrorBox>
            <button type="button" onClick={onSave} disabled={saving || disabled} className={`${BTN_PRIMARY} min-h-14 w-full text-lg`}>
              {saving && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />}
              บันทึก
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
