// การ์ดน้ำหนักบนหน้าแรก: ตัวเลขใหญ่ + เทียบครั้งก่อน + กราฟ 8 ครั้งล่าสุด (เว้นระยะเท่ากันต่อการชั่ง 1 ครั้ง)
// แตะ/ชี้จุดไหน ตัวเลขใหญ่เปลี่ยนเป็นค่าของจุดนั้น · ปล่อย = กลับไปค่าล่าสุด · ลูกศรซ้ายขวาได้
import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useWidth } from "../lib/useWidth";
import { parseLocalDateTime } from "../lib/workoutLog";
import { toNumber } from "../lib/format";
import { FOCUS_RING } from "../lib/ui";

const LAST = 8;
const HEIGHT = 150;
const PAD = { top: 14, right: 40, bottom: 26, left: 20 }; // ซ้าย/ขวาพอให้ป้ายวันที่ตรงกลางจุดไม่ล้น
const DAY_MS = 24 * 60 * 60 * 1000;

const fmt2 = (n) => (Math.round(n * 100) / 100).toString();
const dmText = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
const timeText = (d) => d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
const dateText = (d) => d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });

function yTicks(min, max) {
  const span = Math.max(max - min, 1);
  const step = [0.5, 1, 2, 5, 10, 20].find((s) => span / s <= 3) ?? 50;
  const lo = Math.floor((min - step * 0.2) / step) * step;
  const hi = Math.ceil((max + step * 0.2) / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Number(v.toFixed(2)));
  return ticks;
}

// เทียบกับครั้งก่อนหน้า: "ลดลง 0.1 kg จากครั้งก่อน (2 วันก่อน)"
function changeText(point, prev) {
  if (!prev) return "ครั้งแรกที่บันทึก";
  const diff = Math.round((point.kg - prev.kg) * 100) / 100;
  const days = Math.round((startOfDay(point.t) - startOfDay(prev.t)) / DAY_MS);
  const when = days === 0 ? "วันเดียวกัน" : `${days} วันก่อน`;
  if (diff === 0) return `เท่าเดิมจากครั้งก่อน (${when})`;
  return `${diff < 0 ? "ลดลง" : "เพิ่มขึ้น"} ${fmt2(Math.abs(diff))} kg จากครั้งก่อน (${when})`;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export default function WeightTrend({ weights }) {
  const [boxRef, width] = useWidth();
  const [active, setActive] = useState(null);
  const gradientId = useId();

  // API เรียงใหม่สุดก่อน → เก่า → ใหม่ ทั้งหมด (ใช้เทียบครั้งก่อน) แล้วตัด 8 ครั้งล่าสุดมาวาด
  const all = useMemo(
    () =>
      [...weights]
        .reverse()
        .map((w) => ({ t: parseLocalDateTime(w.measured_at), kg: toNumber(w.weight_kg) }))
        .filter((p) => p.t && p.kg !== null),
    [weights],
  );

  const header = (
    <div className="flex items-center justify-between">
      <h2 className="text-xs font-medium text-subtle">น้ำหนักตัว</h2>
      <Link to="/settings" className={`-my-2 inline-flex min-h-11 items-center gap-0.5 text-sm text-brand hover:text-brand-hover ${FOCUS_RING}`}>
        บันทึก
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );

  if (all.length === 0) {
    return (
      <section aria-label="น้ำหนักตัว" className="space-y-1 bg-surface p-4">
        {header}
        <p className="text-sm text-muted">ยังไม่มีข้อมูลน้ำหนัก — ชั่งแล้วบันทึกเพื่อดูการเปลี่ยนแปลง</p>
      </section>
    );
  }

  const offset = Math.max(all.length - LAST, 0);
  const points = all.slice(offset);
  const shownIndex = active ?? points.length - 1;
  const shown = points[shownIndex];
  const prev = all[offset + shownIndex - 1];
  const [whole, frac] = fmt2(shown.kg).split(".");

  // กราฟ (ต้องมีอย่างน้อย 2 ครั้ง)
  let chart = null;
  if (points.length >= 2 && width > 0) {
    const kgs = points.map((p) => p.kg);
    const ticks = yTicks(Math.min(...kgs), Math.max(...kgs));
    const yMin = ticks[0];
    const yMax = ticks[ticks.length - 1];
    const innerW = width - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const x = (i) => PAD.left + (i / (points.length - 1)) * innerW;
    const y = (kg) => PAD.top + (1 - (kg - yMin) / (yMax - yMin)) * innerH;
    const xy = points.map((p, i) => [x(i), y(p.kg)]);
    const line = xy.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
    const base = PAD.top + innerH;
    const area = `${line}L${xy[xy.length - 1][0].toFixed(1)},${base}L${xy[0][0].toFixed(1)},${base}Z`;
    // วันเดียวกับจุดก่อนหน้า → แสดงเวลาแทนวันที่ (ไม่ซ้ำ "10/12" หลายตัว)
    const xLabels = points.map((p, i) => (i > 0 && startOfDay(p.t) === startOfDay(points[i - 1].t) ? timeText(p.t) : dmText(p.t)));

    const pick = (event) => {
      const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
      const i = Math.round(((px - PAD.left) / innerW) * (points.length - 1));
      setActive(Math.min(Math.max(i, 0), points.length - 1));
    };

    chart = (
      <svg width={width} height={HEIGHT} className="block overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--color-brand)" }} stopOpacity="0.22" />
            <stop offset="100%" style={{ stopColor: "var(--color-brand)" }} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right + 4} y1={y(v)} y2={y(v)} className="stroke-line-strong" strokeWidth="1" />
            <text x={width - PAD.right + 8} y={y(v)} dy="0.32em" className="fill-subtle text-[11px] tabular-nums">
              {fmt2(v)}
            </text>
          </g>
        ))}
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" className="stroke-brand" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {active !== null && (
          <line x1={xy[active][0]} x2={xy[active][0]} y1={PAD.top} y2={base} className="stroke-muted" strokeWidth="1" />
        )}
        {xy.map(([px, py], i) => {
          const selected = i === shownIndex;
          return (
            <g key={i}>
              <circle cx={px} cy={py} r={selected ? 5 : 3} className={`fill-brand ${selected ? "stroke-ink" : ""}`} strokeWidth={selected ? 2 : 0} />
              <text
                x={px}
                y={HEIGHT - 6}
                textAnchor="middle"
                className={`text-[11px] tabular-nums ${selected ? "fill-fg" : "fill-subtle"}`}
              >
                {xLabels[i]}
              </text>
            </g>
          );
        })}
        {/* พื้นที่รับนิ้ว/เมาส์ทั้งกราฟ (เล็งที่วันที่ ไม่ต้องเล็งโดนจุด) */}
        <rect
          x={0}
          y={0}
          width={width}
          height={HEIGHT}
          fill="transparent"
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        />
      </svg>
    );
  }

  function onKey(event) {
    const last = points.length - 1;
    if (event.key === "ArrowLeft") setActive(Math.max(shownIndex - 1, 0));
    else if (event.key === "ArrowRight") setActive(Math.min(shownIndex + 1, last));
    else if (event.key === "Escape") setActive(null);
    else return;
    event.preventDefault();
  }

  return (
    <section aria-label="น้ำหนักตัว" className="space-y-2 bg-surface p-4">
      {header}
      <div aria-live="polite">
        <p className="flex items-baseline">
          <span className="font-display text-6xl leading-none">{whole}</span>
          {frac && <span className="font-display text-3xl leading-none">.{frac}</span>}
          <span className="ml-1.5 text-sm text-muted">kg</span>
        </p>
        <p className="mt-1.5 text-xs text-subtle">
          {dateText(shown.t)} · {timeText(shown.t)}
          {active !== null && active !== points.length - 1 && " · ค่าที่เลือก"}
        </p>
        <p className="text-sm text-muted">{changeText(shown, prev)}</p>
      </div>
      {points.length >= 2 ? (
        <div
          ref={boxRef}
          tabIndex={0}
          role="img"
          aria-label={`กราฟน้ำหนัก ${points.length} ครั้งล่าสุด จาก ${fmt2(points[0].kg)} เป็น ${fmt2(points[points.length - 1].kg)} kg ใช้ลูกศรซ้ายขวาเลือกแต่ละครั้ง`}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
          className={`touch-pan-y select-none pt-2 ${FOCUS_RING}`}
          style={{ height: HEIGHT + 8 }}
        >
          {chart}
        </div>
      ) : (
        <p className="text-xs text-subtle">บันทึกอีกครั้งเพื่อดูกราฟ</p>
      )}
    </section>
  );
}
