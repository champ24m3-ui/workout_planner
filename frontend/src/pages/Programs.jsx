import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Flag, LoaderCircle, Plus, Target } from "lucide-react";
import { getPrograms } from "../api/programs";
import { formatDate } from "../lib/format";
import { programDayLabels } from "../lib/dayTypes";
import { focusLabel } from "../lib/labels";
import ProgramStatusBadge from "../components/ProgramStatusBadge";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

function NewProgramButton({ className = "" }) {
  return (
    <Link
      to="/programs/new"
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-sm bg-brand px-4 py-2 font-semibold text-on-brand transition-colors duration-150 hover:bg-brand-hover ${FOCUS_RING} ${className}`}
    >
      <Plus className="h-5 w-5" aria-hidden="true" />
      สร้างโปรแกรมใหม่
    </Link>
  );
}

function describeDays(programType) {
  const labels = programDayLabels(programType);
  if (labels) return `${labels.length} วัน/สัปดาห์ · ${labels.join(" / ")}`;
  return programType || null;
}

function ProgramCard({ program }) {
  const days = describeDays(program.program_type);
  const focus = focusLabel(program.focus_area);
  return (
    <li>
      <Link
        to={`/programs/${program.program_id}`}
        className={`block rounded-sm border border-line bg-surface p-4 transition-colors duration-150 hover:border-brand hover:bg-surface-2 ${FOCUS_RING}`}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-bold text-fg">{program.program_name}</h2>
          <ProgramStatusBadge status={program.status} />
        </div>
        <dl className="mt-2 space-y-1.5 text-sm text-muted">
          {focus && (
            <div className="flex items-center gap-1.5">
              <Target className="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
              <dt>เป้าหมาย:</dt>
              <dd>{focus}</dd>
            </div>
          )}
          {days && (
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
              <dt>ตาราง:</dt>
              <dd>{days}</dd>
            </div>
          )}
          {program.start_date && (
            <div className="flex items-center gap-1.5">
              <Flag className="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
              <dt>เริ่ม:</dt>
              <dd>{formatDate(program.start_date)}</dd>
            </div>
          )}
        </dl>
        <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand">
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
      <div role="alert" className="rounded-sm border border-danger/40 bg-danger-bg p-4 text-danger">
        โหลดรายการโปรแกรมไม่สำเร็จ: {error}
      </div>
    );
  }
  if (programs === null) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>
            <span className="block font-display text-6xl leading-[0.9]">PROGRAMS</span>
          <span className="mt-1 block text-lg font-bold">โปรแกรมของฉัน</span>
          </h1>
          {programs.length > 0 && (
            <p className="text-sm text-muted">ทั้งหมด {programs.length} โปรแกรม · ใหม่สุดอยู่บน</p>
          )}
        </div>
        {programs.length > 0 && <NewProgramButton />}
      </div>

      {programs.length === 0 ? (
        <div className="border border-dashed border-line-strong p-8 text-center">
          <p className="font-semibold text-fg">ยังไม่มีโปรแกรม</p>
          <p className="mt-1 text-sm text-muted">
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
