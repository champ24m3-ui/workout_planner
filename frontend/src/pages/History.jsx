import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight, LoaderCircle } from "lucide-react";
import { getProgram, getPrograms } from "../api/programs";
import { getSession, listSessions } from "../api/sessions";
import { sessionDayName } from "../lib/dayTypes";
import { sessionTimeText } from "../lib/workoutLog";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

// "2026-12-08" → { day: "08", month: "ธ.ค.", year: 2569 }
function dateParts(value) {
  const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
  return { day: String(d).padStart(2, "0"), month: MONTHS[m - 1], year: y + 543 };
}

export default function History() {
  const [state, setState] = useState(null); // { sessions, programs } | { error }

  useEffect(() => {
    let cancelled = false;
    // ชื่อโปรแกรมไม่อยู่ใน session → โหลดรายการโปรแกรมมา map (ถ้าพังก็ยังแสดงประวัติได้)
    Promise.all([listSessions(), getPrograms().catch(() => [])])
      .then(([sessions, programs]) => {
        if (!cancelled) setState({ sessions, programs });
      })
      .catch((err) => {
        if (!cancelled) setState({ error: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ชื่อวันที่เล่น ("Upper") ต้องดูจากเซ็ตของแต่ละครั้ง → โหลดรายละเอียดทีหลัง ระหว่างนั้น/ถ้าพังใช้ชื่อโปรแกรมไปก่อน
  const [dayNames, setDayNames] = useState({}); // session_id → "Upper"
  useEffect(() => {
    const sessions = state?.sessions?.filter((s) => s.program_id !== null);
    if (!sessions?.length) return undefined;
    let cancelled = false;
    const programs = new Map();
    const programOf = (id) => {
      if (!programs.has(id)) programs.set(id, getProgram(id).catch(() => null));
      return programs.get(id);
    };
    Promise.all(
      sessions.map(async (s) => {
        const [detail, program] = await Promise.all([getSession(s.session_id).catch(() => null), programOf(s.program_id)]);
        return [s.session_id, detail && sessionDayName(detail, program)];
      }),
    ).then((pairs) => !cancelled && setDayNames(Object.fromEntries(pairs.filter(([, name]) => name))));
    return () => {
      cancelled = true;
    };
  }, [state]);

  const programNames = useMemo(
    () => new Map((state?.programs ?? []).map((p) => [p.program_id, p.program_name])),
    [state],
  );

  const heading = (
    <h1>
      <span className="block font-display text-6xl leading-[0.9]">HISTORY</span>
      <span className="mt-1 block text-lg font-bold">ประวัติการฝึก</span>
    </h1>
  );

  if (!state) {
    return (
      <div className="space-y-5">
        {heading}
        <p role="status" className="flex items-center gap-2 text-muted">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          กำลังโหลด...
        </p>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="space-y-5">
        {heading}
        <div role="alert" className="border border-danger/40 bg-danger-bg p-4 text-danger">
          โหลดประวัติไม่สำเร็จ: {state.error}
        </div>
      </div>
    );
  }

  const { sessions } = state;

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        {heading}
        {sessions.length > 0 && (
          <p className="text-right leading-none text-muted">
            <span className="block font-display text-4xl text-fg">{sessions.length}</span>
            <span className="text-xs">ครั้ง</span>
          </p>
        )}
      </div>

      {sessions.length === 0 ? (
        <div className="space-y-4 border border-dashed border-line-strong p-6 text-center">
          <p className="text-muted">ยังไม่มีประวัติการฝึก — เริ่มฝึกครั้งแรกแล้วกด "จบการฝึก" ประวัติจะขึ้นที่นี่</p>
          <Link
            to="/"
            className={`inline-flex min-h-11 items-center gap-1.5 text-sm text-brand hover:text-brand-hover ${FOCUS_RING}`}
          >
            ไปหน้าหลักเพื่อเริ่มฝึก
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <ol className="space-y-2">
          {sessions.map((session) => {
            const { day, month, year } = dateParts(session.session_date);
            const programName =
              session.program_id === null
                ? "ฝึกอิสระ"
                : dayNames[session.session_id] ?? programNames.get(session.program_id) ?? `โปรแกรม #${session.program_id}`;
            return (
              <li key={session.session_id}>
                <Link
                  to={`/history/${session.session_id}`}
                  className={`grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 bg-surface px-4 py-3 transition-colors duration-150 hover:bg-surface-2 ${FOCUS_RING}`}
                >
                  <span className="text-center leading-none">
                    <span className="block font-display text-4xl">{day}</span>
                    <span className="text-xs text-muted">
                      {month} {String(year).slice(2)}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{programName}</span>
                    <span className="block text-sm text-muted">{sessionTimeText(session)}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 text-subtle" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
