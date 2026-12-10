// หน้าต่างเลือก RPE (6–10 ทีละ 0.5) พร้อมคำอธิบายว่าเหลือแรงอีกกี่ครั้ง
// DB รับ 1–10 ทีละ 0.5 · ตัวเลือกเริ่มที่ 6 เพราะต่ำกว่านั้นเบาเกินกว่าจะนับเป็น working set
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING } from "../../lib/ui";

const RPE_INFO = {
  10: ["สุดแรง", "ในเซ็ตนั้นยกต่อไม่ไหวแล้ว แม้แต่ครั้งเดียว"],
  9.5: ["หนักมาก", "ในเซ็ตนั้นยกต่อไม่ไหวแล้ว แต่ถ้าเพิ่มน้ำหนักอีกนิด ก็ยังยกจำนวนครั้งเท่าเดิมได้"],
  9: ["หนักมาก", "ในเซ็ตนั้นยังยกต่อได้อีก 1 ครั้งก่อนหมดแรง"],
  8.5: ["หนักมาก", "ในเซ็ตนั้นยังยกต่อได้อีก 1 ครั้งแน่ ๆ อาจได้ถึง 2 ครั้ง"],
  8: ["หนัก", "ในเซ็ตนั้นยังยกต่อได้อีก 2 ครั้งก่อนหมดแรง"],
  7.5: ["หนัก", "ในเซ็ตนั้นยังยกต่อได้อีก 2 ครั้งแน่ ๆ อาจได้ถึง 3 ครั้ง"],
  7: ["หนัก", "ในเซ็ตนั้นยังยกต่อได้อีก 3 ครั้งก่อนหมดแรง"],
  6.5: ["ปานกลาง", "ในเซ็ตนั้นยังยกต่อได้อีก 3–4 ครั้งก่อนหมดแรง"],
  6: ["ปานกลาง", "ในเซ็ตนั้นยังยกต่อได้อีก 4 ครั้งขึ้นไป"],
};
const OPTIONS = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

// value = ค่าเดิมเป็นข้อความ ("" = ยังไม่ใส่) · onDone("8.5") หรือ onDone("") เมื่อกดล้าง
export default function RpeSheet({ value, onDone, onClose }) {
  const ref = useRef(null);
  const [picked, setPicked] = useState(value === "" ? null : Number(value));
  const info = RPE_INFO[picked];

  useEffect(() => {
    ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label="เลือก RPE"
      className="m-0 mt-auto max-h-none w-full max-w-none rounded-t-lg border-t border-line-strong bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-fg backdrop:bg-ink/80 sm:mx-auto sm:max-w-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl">ใส่ RPE</h2>
          <p className="text-sm text-muted">ตอนวางน้ำหนักลง ยังยกต่อได้อีกกี่ครั้ง</p>
        </div>
        <button type="button" onClick={onClose} aria-label="ปิด" className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 ${FOCUS_RING}`}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 flex min-h-24 items-center gap-5 rounded-lg bg-surface-2 px-5 py-4" aria-live="polite">
        <span className="w-20 font-display text-6xl leading-none">{picked ?? "-"}</span>
        <span>
          {/* ค่าเก่าที่ต่ำกว่า 6 (DB รับ 1–10) ยังแสดงได้ แค่ไม่มีคำอธิบาย */}
          <b className="block text-lg">{info ? info[0] : picked === null ? "ยังไม่ได้เลือก" : "เบา"}</b>
          <span className="text-sm text-muted">{info ? info[1] : "แตะตัวเลขด้านล่าง"}</span>
        </span>
      </div>

      <div className="mt-4 grid grid-cols-5 gap-2">
        {OPTIONS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={picked === n}
            onClick={() => setPicked(n)}
            className={`min-h-12 rounded-lg border text-lg font-medium ${FOCUS_RING} ${picked === n ? "border-brand bg-brand/15" : "border-line-strong"}`}
          >
            {n}
          </button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onDone("")} className={`${BTN_SECONDARY} min-h-14`}>
          ล้าง
        </button>
        <button type="button" onClick={() => onDone(picked === null ? "" : String(picked))} className={`${BTN_PRIMARY} min-h-14`}>
          เสร็จ
        </button>
      </div>
    </dialog>
  );
}
