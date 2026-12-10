// กล่องยืนยันก่อนทำสิ่งที่ย้อนกลับไม่ได้ (เปิดด้วย dialogRef.current.showModal())
import { LoaderCircle } from "lucide-react";
import { BTN_PRIMARY, BTN_SECONDARY } from "../lib/ui";

export default function ConfirmDialog({ dialogRef, title, body, confirmLabel, cancelLabel = "ยกเลิก", danger = false, busy = false, onConfirm }) {
  return (
    <dialog ref={dialogRef} className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-sm border border-line-strong bg-surface p-5 text-fg backdrop:bg-ink/80">
      <h2 className="text-lg font-bold">{title}</h2>
      {body && <p className="mt-2 text-muted">{body}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" autoFocus onClick={() => dialogRef.current?.close()} disabled={busy} className={BTN_SECONDARY}>
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={danger ? `${BTN_SECONDARY} border-danger text-danger hover:bg-danger-bg` : BTN_PRIMARY}
        >
          {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
