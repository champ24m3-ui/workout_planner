import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Clock,
  Gauge,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  Rocket,
  Target,
} from "lucide-react";
import { api } from "../api/client";
import { getProfile } from "../api/profile";
import { getPrograms } from "../api/programs";
import { programDayLabels } from "../lib/dayTypes";
import { formatDate } from "../lib/format";
import { focusLabel, LEVEL_LABELS, LOCATION_LABELS } from "../lib/labels";

// GET /sessions — ไฟล์ api/sessions.js เป็นของคนที่ 3 จึงเรียกผ่าน api() ตรง ๆ
const getSessions = () => api("/sessions");

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";
const PRIMARY_LINK = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white transition-colors duration-150 hover:bg-indigo-700 ${FOCUS_RING}`;
const TEXT_LINK = `inline-flex min-h-11 items-center gap-1 rounded-lg text-sm font-medium text-indigo-700 hover:underline ${FOCUS_RING}`;

// ผลของแต่ละส่วนโหลดแยกกัน ส่วนไหนพังไม่ทำให้ส่วนอื่นหาย
const settle = (promise) =>
  promise.then(
    (data) => ({ data, error: null }),
    (err) => ({ data: null, error: err }),
  );

function Card({ icon: Icon, title, action, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function SectionError({ message }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
      โหลดไม่สำเร็จ: {message}
    </p>
  );
}

function ProfileSummary({ profile }) {
  const items = [
    { icon: Gauge, label: "ระดับ", value: LEVEL_LABELS[profile.fitness_level] ?? profile.fitness_level },
    { icon: Target, label: "เป้าหมาย", value: focusLabel(profile.primary_goal) },
    { icon: CalendarDays, label: "วัน/สัปดาห์", value: `${profile.days_per_week} วัน` },
    { icon: Clock, label: "นาที/ครั้ง", value: `${profile.minutes_per_session} นาที` },
    {
      icon: MapPin,
      label: "สถานที่",
      value: LOCATION_LABELS[profile.workout_location] ?? profile.workout_location,
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map(({ icon: Icon, label, value }) => (
        <div key={label} className="rounded-xl bg-slate-50 p-3">
          <dt className="flex items-center gap-1.5 text-xs text-slate-500">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </dt>
          <dd className="mt-0.5 font-semibold text-slate-900">{value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Dashboard() {
  const [state, setState] = useState(null); // { profile, programs, sessions } แต่ละตัว = { data, error }

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      settle(
        getProfile().catch((err) => {
          if (err.status === 404) return null; // ยังไม่มี profile
          throw err;
        }),
      ),
      settle(getPrograms()),
      settle(getSessions()),
    ]).then(([profile, programs, sessions]) => {
      if (!cancelled) setState({ profile, programs, sessions });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!state) {
    return (
      <p role="status" className="flex items-center gap-2 text-slate-600">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }

  const { profile, programs, sessions } = state;

  // ยังไม่มี profile → ชวนเริ่มต้นใช้งานก่อน
  if (!profile.error && profile.data === null) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">ยินดีต้อนรับ</h1>
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white">
            <Rocket className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">เริ่มต้นใช้งาน</h2>
          <p className="mt-1 text-sm text-slate-600">
            ตอบ 3 ขั้นสั้น ๆ เรื่องระดับ เป้าหมาย เวลา และอุปกรณ์ แล้วระบบจะจัดตารางฝึกให้
          </p>
          <Link to="/onboarding" className={`${PRIMARY_LINK} mt-4`}>
            เริ่มตั้งค่า
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      </div>
    );
  }

  // โปรแกรมปัจจุบัน = ตัวแรกที่ ACTIVE (รายการเรียงใหม่สุดก่อน)
  const current = programs.data?.find((p) => p.status?.toUpperCase() === "ACTIVE") ?? null;
  const currentDays = current ? programDayLabels(current.program_type) : null;
  const lastSession = sessions.data?.[0] ?? null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">หน้าหลัก</h1>

      <Card
        icon={ClipboardList}
        title="โปรแกรมปัจจุบัน"
        action={
          current && (
            <Link to="/programs" className={TEXT_LINK}>
              ทั้งหมด
            </Link>
          )
        }
      >
        {programs.error ? (
          <SectionError message={programs.error.message} />
        ) : current ? (
          <div className="space-y-3">
            <div>
              <p className="text-lg font-semibold text-slate-900">{current.program_name}</p>
              {currentDays && (
                <p className="text-sm text-slate-600">
                  {currentDays.length} วัน/สัปดาห์ · {currentDays.join(" / ")}
                </p>
              )}
            </div>
            <Link to={`/programs/${current.program_id}`} className={PRIMARY_LINK}>
              ดูตารางฝึก
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">ยังไม่มีโปรแกรมที่ใช้อยู่ ให้ระบบจัดตารางให้ได้เลย</p>
            <Link to="/programs/new" className={PRIMARY_LINK}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              สร้างโปรแกรมใหม่
            </Link>
          </div>
        )}
      </Card>

      <Card icon={CalendarCheck} title="การฝึกล่าสุด">
        {sessions.error ? (
          <SectionError message={sessions.error.message} />
        ) : lastSession ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-slate-900">
              <span className="font-semibold">{formatDate(lastSession.session_date)}</span>
            </p>
            <Link to={`/history/${lastSession.session_id}`} className={TEXT_LINK}>
              ดูรายละเอียด
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            ยังไม่มีการฝึก — เปิดโปรแกรมแล้วกด "เริ่มฝึกวันนี้" เพื่อบันทึกครั้งแรก
          </p>
        )}
      </Card>

      <Card
        icon={Gauge}
        title="ข้อมูลของฉัน"
        action={
          profile.data && (
            <Link to="/onboarding" className={TEXT_LINK}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              แก้ไข
            </Link>
          )
        }
      >
        {profile.error ? (
          <SectionError message={profile.error.message} />
        ) : (
          <ProfileSummary profile={profile.data} />
        )}
      </Card>
    </div>
  );
}
