import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard.jsx";
import Onboarding from "./pages/Onboarding.jsx";
import Programs from "./pages/Programs.jsx";
import NewProgram from "./pages/NewProgram.jsx";
import ProgramView from "./pages/ProgramView.jsx";
import Logger from "./pages/Logger.jsx";
import History from "./pages/History.jsx";
import SessionDetail from "./pages/SessionDetail.jsx";

const NAV_ITEMS = [
  { to: "/", label: "หน้าหลัก", end: true },
  { to: "/onboarding", label: "ตั้งค่า" },
  { to: "/programs", label: "โปรแกรม" },
  { to: "/history", label: "ประวัติ" },
];

function NavBar() {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-3xl items-center gap-1 overflow-x-auto px-4 py-2">
        <span className="mr-2 shrink-0 font-bold text-indigo-600">Workout Planner</span>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${
                isActive ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-slate-100"
              }`
            }
          >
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
