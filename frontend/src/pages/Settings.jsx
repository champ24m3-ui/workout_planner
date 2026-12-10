// ตั้งค่า: ข้อมูลของฉัน · บันทึกน้ำหนัก · ตั้งค่าใหม่ · ออกจากระบบ
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, LoaderCircle, LogOut, Plus } from "lucide-react";
import { getProfile } from "../api/profile";
import { getUserEquipment } from "../api/equipment";
import { addWeight, listWeights } from "../api/body";
import { clearSession, getSession } from "../lib/auth";
import { formatDate, toNumber } from "../lib/format";
import { focusLabel, LEVEL_LABELS, LOCATION_LABELS } from "../lib/labels";
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING, INPUT } from "../lib/ui";
import { ErrorBox, Spinner } from "../components/Feedback";
import WeightChart from "../components/WeightChart";

function Row({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value ?? "-"}</dd>
    </div>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const session = getSession();
  const [data, setData] = useState(null); // { profile, equipment, weights } | { error }
  const [weight, setWeight] = useState("");
  const [saving, setSaving] = useState(false);
  const [weightError, setWeightError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getProfile().catch((err) => (err.status === 404 ? null : Promise.reject(err))),
      getUserEquipment(),
      listWeights().catch(() => []),
    ])
      .then(([profile, equipment, weights]) => !cancelled && setData({ profile, equipment, weights, year: new Date().getFullYear() }))
      .catch((err) => !cancelled && setData({ error: err.message }));
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveWeight(event) {
    event.preventDefault();
    const n = Number(weight);
    if (!/^\d{2,3}(\.\d)?$/.test(weight.trim()) || n < 20 || n > 400) return setWeightError("20–400 kg");
    setSaving(true);
    setWeightError("");
    try {
      const row = await addWeight(n);
      setData((prev) => ({ ...prev, weights: [row, ...prev.weights] }));
      setWeight("");
    } catch (err) {
      setWeightError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function redoSetup() {
    sessionStorage.removeItem("wrkt.setup");
    navigate("/setup");
  }

  function logout() {
    clearSession();
    navigate("/login", { replace: true });
  }

  const heading = (
    <h1>
      <span className="block font-display text-6xl leading-[0.9]">SETTINGS</span>
      <span className="mt-1 block text-lg font-bold">ตั้งค่า</span>
    </h1>
  );

  if (!data) return <div className="space-y-5">{heading}<Spinner /></div>;
  if (data.error) return <div className="space-y-5">{heading}<ErrorBox>{data.error}</ErrorBox></div>;

  const p = data.profile;
  const latest = data.weights[0];
  const age = p?.birth_date ? data.year - Number(p.birth_date.slice(0, 4)) : null;

  return (
    <div className="space-y-8">
      {heading}

      <section>
        <p className="font-display text-4xl leading-none">{p?.name ?? "-"}</p>
        <p className="mt-1 text-sm text-muted">
          บัญชี {session?.username}
        </p>
        {p && (
          <dl className="mt-4 divide-y divide-line border-y border-line">
            <Row label="ระดับ" value={LEVEL_LABELS[p.fitness_level] ?? p.fitness_level} />
            <Row label="เป้าหมาย" value={focusLabel(p.primary_goal)} />
            <Row label="ตาราง" value={`${p.days_per_week} วัน × ${p.minutes_per_session} นาที`} />
            <Row label="สถานที่" value={`${LOCATION_LABELS[p.workout_location] ?? p.workout_location} · อุปกรณ์ ${data.equipment.length} ชิ้น`} />
            <Row label="ส่วนสูง / อายุ" value={`${toNumber(p.height_cm) ?? "-"} cm · ${age ?? "-"} ปี`} />
          </dl>
        )}
        <button type="button" onClick={redoSetup} className={`mt-3 flex min-h-12 w-full items-center justify-between text-brand hover:text-brand-hover ${FOCUS_RING}`}>
          ตั้งค่าใหม่ทั้งหมด
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">น้ำหนักตัว</h2>
          {latest && (
            <p className="text-sm text-muted">
              ล่าสุด <span className="font-display text-xl text-fg">{toNumber(latest.weight_kg)}</span> kg ·{" "}
              {formatDate(latest.measured_at)}
            </p>
          )}
        </div>
        <form onSubmit={saveWeight} noValidate className="flex gap-2">
          <input
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="kg วันนี้"
            aria-label="น้ำหนักวันนี้ kg"
            className={`${INPUT} font-display text-2xl`}
          />
          <button type="submit" disabled={saving || !weight} className={`${BTN_PRIMARY} shrink-0`}>
            {saving ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Plus className="h-5 w-5" aria-hidden="true" />}
            บันทึก
          </button>
        </form>
        <ErrorBox>{weightError}</ErrorBox>
        <WeightChart weights={data.weights} />
      </section>

      <button type="button" onClick={logout} className={`${BTN_SECONDARY} w-full`}>
        <LogOut className="h-5 w-5" aria-hidden="true" />
        ออกจากระบบ
      </button>
    </div>
  );
}
