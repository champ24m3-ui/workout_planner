import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { login } from "../api/auth";
import { getProfile } from "../api/profile";
import { saveSession } from "../lib/auth";
import { BTN_PRIMARY, INPUT } from "../lib/ui";
import { ErrorBox } from "../components/Feedback";

// บัญชีมีแค่ที่ seed ไว้ใน backend (ไม่มีปุ่มสมัคร) — docs/team/LOGIN_SETUP.md
export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const name = username.trim();
    if (!name || !password) return setError("กรอกชื่อผู้ใช้และรหัสผ่าน");
    setBusy(true);
    setError("");
    try {
      const { token, user_id, username: user, name: displayName } = await login(name, password);
      saveSession({ token, user_id, username: user, name: displayName });
      // ยังไม่มี profile (404) = ผู้ใช้ใหม่ → บังคับตั้งค่าก่อน
      const hasProfile = await getProfile().then(
        () => true,
        (err) => (err.status === 404 ? false : Promise.reject(err)),
      );
      navigate(hasProfile ? "/" : "/setup", { replace: true });
    } catch (err) {
      setError(err.status === 401 ? "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" : err.message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-10">
      <p className="font-display text-3xl tracking-wide">
        WRKT<span className="text-brand">/</span>
      </p>
      <h1 className="mt-10 font-display text-6xl leading-[0.9]">
        HELLO<span className="text-brand">.</span>
      </h1>
      <p className="mt-2 text-muted">เข้าสู่ระบบเพื่อเริ่มฝึก</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-3">
        <label className="block">
          <span className="sr-only">ชื่อผู้ใช้</span>
          <input
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="ชื่อผู้ใช้"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={INPUT}
          />
        </label>
        <label className="block">
          <span className="sr-only">รหัสผ่าน</span>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="รหัสผ่าน"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={INPUT}
          />
        </label>
        <ErrorBox>{error}</ErrorBox>
        <button type="submit" disabled={busy} className={`${BTN_PRIMARY} w-full`}>
          {busy && <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />}
          เข้าสู่ระบบ
        </button>
      </form>
    </main>
  );
}
