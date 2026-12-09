import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { ClipboardList, Dumbbell, History as HistoryIcon, House, Settings } from "lucide-react";
import Dashboard from "./pages/Dashboard.jsx";
import Onboarding from "./pages/Onboarding.jsx";
import Programs from "./pages/Programs.jsx";
import NewProgram from "./pages/NewProgram.jsx";
import ProgramView from "./pages/ProgramView.jsx";
import Logger from "./pages/Logger.jsx";
import History from "./pages/History.jsx";
import SessionDetail from "./pages/SessionDetail.jsx";

const NAV_ITEMS = [
  { to: "/", label: "หน้าหลัก", icon: House, end: true },
  { to: "/onboarding", label: "ตั้งค่า", icon: Settings },
  { to: "/programs", label: "โปรแกรม", icon: ClipboardList },
  { to: "/history", label: "ประวัติ", icon: HistoryIcon },
];

function NavBar() {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-3xl items-stretch gap-1 overflow-x-auto px-4">
        <span className="mr-3 flex shrink-0 items-center gap-1.5 font-bold text-indigo-600">
          <Dumbbell className="h-5 w-5" aria-hidden="true" />
          Workout Planner
        </span>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            // หน้าปัจจุบัน = ขีดสีม่วงใต้ข้อความ (ไม่มีพื้นหลัง)
            className={({ isActive }) =>
              `flex min-h-12 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                isActive
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`
            }
          >
            <item.icon className="h-4 w-4" aria-hidden="true" />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}

function NotFound() {
  return <p className="text-slate-600">ไม่พบหน้านี้</p>;
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <NavBar />
        <main className="mx-auto max-w-3xl px-4 py-6">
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
      </div>
    </BrowserRouter>
  );
}
