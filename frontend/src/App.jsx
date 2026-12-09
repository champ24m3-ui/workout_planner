import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { ClipboardList, History as HistoryIcon, House, Settings } from "lucide-react";
import Dashboard from "./pages/Dashboard.jsx";
import Onboarding from "./pages/Onboarding.jsx";
import Programs from "./pages/Programs.jsx";
import NewProgram from "./pages/NewProgram.jsx";
import ProgramView from "./pages/ProgramView.jsx";
import Logger from "./pages/Logger.jsx";
import History from "./pages/History.jsx";
import SessionDetail from "./pages/SessionDetail.jsx";

// ลำดับเดียวกับแบบตัวอย่าง: หน้าหลัก · โปรแกรม · ประวัติ · ตั้งค่า
const NAV_ITEMS = [
  { to: "/", label: "หน้าหลัก", icon: House, end: true },
  { to: "/programs", label: "โปรแกรม", icon: ClipboardList },
  { to: "/history", label: "ประวัติ", icon: HistoryIcon },
  { to: "/onboarding", label: "ตั้งค่า", icon: Settings },
];

// แถบบน: แค่โลโก้
function TopBar() {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-ink/95 backdrop-blur">
      <div className="mx-auto flex min-h-12 max-w-3xl items-center px-4">
        <NavLink
          to="/"
          aria-label="Workout Planner หน้าหลัก"
          className="font-display text-2xl tracking-wide text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          WRKT<span className="text-brand">/</span>
        </NavLink>
      </div>
    </header>
  );
}

// เมนูหลักอยู่ด้านล่างจอเสมอ (กดง่ายด้วยนิ้วโป้งบนมือถือ)
// หน้าปัจจุบัน = ขีดสีเขียวใต้ข้อความ (ไม่มีพื้นหลัง)
function BottomNav() {
  return (
    <nav
      aria-label="เมนูหลัก"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <div className="mx-auto grid max-w-3xl grid-cols-4">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `group flex min-h-16 flex-col items-center justify-center gap-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
                isActive ? "font-bold text-fg" : "text-muted hover:text-fg"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className={`h-5 w-5 ${isActive ? "text-brand" : ""}`} aria-hidden="true" />
                <span className={`border-b-[3px] pb-0.5 ${isActive ? "border-brand" : "border-transparent"}`}>
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function NotFound() {
  return <p className="text-muted">ไม่พบหน้านี้</p>;
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-ink text-fg">
        <TopBar />
        {/* pb-28 = เว้นที่ให้เมนูด้านล่าง ไม่ให้บังเนื้อหาท้ายหน้า */}
        <main className="mx-auto max-w-3xl px-4 pt-6 pb-28">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/programs" element={<Programs />} />
            <Route path="/programs/new" element={<NewProgram />} />
            <Route path="/programs/:programId" element={<ProgramView />} />
            <Route path="/logger" element={<Logger />} />
            <Route path="/history" element={<History />} />
            <Route path="/history/:sessionId" element={<SessionDetail />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <BottomNav />
      </div>
    </BrowserRouter>
  );
}
