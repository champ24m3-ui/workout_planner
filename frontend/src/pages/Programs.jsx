import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, ClipboardList, Flag, LoaderCircle, Plus, Target } from "lucide-react";
import { getPrograms } from "../api/programs";
import { formatDate } from "../lib/format";
import { programDayLabels } from "../lib/dayTypes";

const FOCUS_LABELS = {
  "Build muscle": "เพิ่มกล้ามเนื้อ",
  "Lose fat": "ลดไขมัน",
  "General fitness": "สุขภาพทั่วไป",
};

// สถานะแสดงเป็นข้อความเสมอ (ไม่ใช้สีอย่างเดียว)
const STATUS_STYLES = {
  ACTIVE: { label: "กำลังใช้", className: "bg-emerald-100 text-emerald-800" },
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";

function NewProgramButton({ className = "" }) {
  return (
    <Link
      to="/programs/new"
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white transition-colors duration-150 hover:bg-indigo-700 ${FOCUS_RING} ${className}`}
    >
      <Plus className="h-5 w-5" aria-hidden="true" />
      สร้างโปรแกรมใหม่
    </Link>
  );
}

function StatusBadge({ status }) {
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

function describeDays(programType) {
  const labels = programDayLabels(programType);
  if (labels) return `${labels.length} วัน/สัปดาห์ · ${labels.join(" / ")}`;
  return programType || null;
}

function ProgramCard({ program }) {
  const days = describeDays(program.program_type);
  const focus = program.focus_area ? FOCUS_LABELS[program.focus_area] ?? program.focus_area : null;
  return (
    <li>
      <Link
        to={`/programs/${program.program_id}`}
        className={`block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors duration-150 hover:border-indigo-300 hover:bg-indigo-50/40 ${FOCUS_RING}`}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-bold text-slate-900">{program.program_name}</h2>
          <StatusBadge status={program.status} />
        </div>
        <dl className="mt-2 space-y-1.5 text-sm text-slate-600">
          {focus && (
            <div className="flex items-center gap-1.5">
              <Target className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <dt>เป้าหมาย:</dt>
              <dd>{focus}</dd>
            </div>
          )}
          {days && (
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <dt>ตาราง:</dt>
              <dd>{days}</dd>
            </div>
          )}
          {program.start_date && (
            <div className="flex items-center gap-1.5">
              <Flag className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <dt>เริ่ม:</dt>
              <dd>{formatDate(program.start_date)}</dd>
            </div>
          )}
        </dl>
        <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-700">
          ดูตารางฝึก
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </p>
      </Link>
    </li>
  );
}

export default function Programs() {
  const [programs, setPrograms] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getPrograms()
      .then((data) => {
        if (!cancelled) setPrograms(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
        โหลดรายการโปรแกรมไม่สำเร็จ: {error}
      </div>
    );
  }
  if (programs === null) {
    return (
      <p role="status" className="flex items-center gap-2 text-slate-600">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">โปรแกรมของฉัน</h1>
          {programs.length > 0 && (
            <p className="text-sm text-slate-600">ทั้งหมด {programs.length} โปรแกรม · ใหม่สุดอยู่บน</p>
          )}
        </div>
        {programs.length > 0 && <NewProgramButton />}
      </div>

      {programs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
            <ClipboardList className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-semibold text-slate-800">ยังไม่มีโปรแกรม</p>
          <p className="mt-1 text-sm text-slate-600">
            ให้ระบบจัดตารางฝึกตามข้อมูลและอุปกรณ์ที่คุณตั้งไว้
          </p>
          <NewProgramButton className="mt-4" />
        </div>
      ) : (
        <ul className="space-y-3">
          {programs.map((program) => (
            <ProgramCard key={program.program_id} program={program} />
          ))}
        </ul>
      )}
    </div>
  );
}
