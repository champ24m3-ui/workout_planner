// กราฟน้ำหนักตัว (GET /body-measurements) — เส้นเดียว สีแบรนด์ แกน y ตัวเลขกลม ๆ
// ชี้/แตะ/ลูกศร = เส้นแนวตั้ง + ค่า ณ จุดนั้น · มีตารางให้เปิดดูทุกค่า
import { useEffect, useMemo, useState } from "react";
import { parseLocalDateTime } from "../lib/workoutLog";
import { toNumber } from "../lib/format";
import { FOCUS_RING } from "../lib/ui";

const HEIGHT = 168;
const PAD = { top: 16, right: 16, bottom: 26, left: 36 };

const kgText = (n) => `${Number.isInteger(n) ? n : n.toFixed(1)}`;
const dayText = (d) => d.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
const timeText = (d) => d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
const sameDay = (a, b) => a.toDateString() === b.toDateString();

// ขั้นของแกน y ให้ได้ ~3–4 เส้น ที่เป็นตัวเลขกลม
function yTicks(min, max) {
  const span = Math.max(max - min, 1);
  const step = [0.5, 1, 2, 5, 10, 20].find((s) => span / s <= 2.5) ?? 50;
  const lo = Math.floor((min - step * 0.25) / step) * step;
  const hi = Math.ceil((max + step * 0.25) / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Number(v.toFixed(2)));
  return ticks;
}

// ความกว้างจริงของกล่อง (ตัวหนังสือในกราฟไม่ยืดตามจอ)
// callback ref: เริ่มวัดตอนกล่องโผล่จริง (เช่นเพิ่งบันทึกน้ำหนักครั้งที่ 2)
function useWidth() {
  const [el, setEl] = useState(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, width];
}

export default function WeightChart({ weights }) {
  const [boxRef, width] = useWidth();
  const [active, setActive] = useState(null); // index ของจุดที่ชี้อยู่

  // API เรียงใหม่สุดก่อน → กลับเป็นเก่า → ใหม่
  const points = useMemo(
    () =>
      [...weights]
        .reverse()
        .map((w) => ({ t: parseLocalDateTime(w.measured_at), kg: toNumber(w.weight_kg) }))
        .filter((p) => p.t && p.kg !== null),
    [weights],
  );

  if (points.length < 2) {
    return <p className="text-sm text-muted">บันทึกน้ำหนักอย่างน้อย 2 ครั้งเพื่อดูกราฟ</p>;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const diff = Number((last.kg - first.kg).toFixed(1));
  const kgs = points.map((p) => p.kg);
  const ticks = yTicks(Math.min(...kgs), Math.max(...kgs));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const t0 = first.t.getTime();
  const t1 = last.t.getTime();
  const innerW = Math.max(width - PAD.left - PAD.right, 1);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (t) => PAD.left + (t1 === t0 ? innerW / 2 : ((t - t0) / (t1 - t0)) * innerW);
  const y = (kg) => PAD.top + (1 - (kg - yMin) / (yMax - yMin)) * innerH;
  const xy = points.map((p) => [x(p.t.getTime()), y(p.kg)]);
  const line = xy.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
  const area = `${line}L${xy[xy.length - 1][0].toFixed(1)},${PAD.top + innerH}L${xy[0][0].toFixed(1)},${PAD.top + innerH}Z`;
  const oneDay = sameDay(first.t, last.t);
  const xLabel = (d) => (oneDay ? timeText(d) : dayText(d));

  // จุดที่ใกล้ตำแหน่งนิ้ว/เมาส์ที่สุด (เล็งที่วันที่ ไม่ต้องเล็งโดนเส้น)
  function pick(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    let best = 0;
    xy.forEach(([qx], i) => {
      if (Math.abs(qx - px) <= Math.abs(xy[best][0] - px)) best = i; // เท่ากัน = เอาค่าที่ใหม่กว่า
    });
    setActive(best);
  }

  function onKey(event) {
    if (event.key === "ArrowLeft") setActive((i) => Math.max((i ?? points.length) - 1, 0));
    else if (event.key === "ArrowRight") setActive((i) => Math.min((i ?? -1) + 1, points.length - 1));
    else return;
    event.preventDefault();
  }

  const shown = active === null ? null : points[active];
  const [ax, ay] = active === null ? [0, 0] : xy[active];
  const tipLeft = Math.min(Math.max(ax, 64), width - 64);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {diff === 0 ? "คงที่" : `${diff > 0 ? "▲ +" : "▼ −"}${kgText(Math.abs(diff))} kg`} ตั้งแต่{" "}
        {oneDay ? `${timeText(first.t)} วันนี้` : dayText(first.t)} · {points.length} ครั้ง
      </p>

      <div
        ref={boxRef}
        tabIndex={0}
        role="img"
        aria-label={`กราฟน้ำหนัก ${points.length} ครั้ง จาก ${kgText(first.kg)} เป็น ${kgText(last.kg)} kg ใช้ลูกศรซ้ายขวาดูแต่ละค่า`}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        className={`relative touch-pan-y select-none ${FOCUS_RING}`}
        style={{ height: HEIGHT }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} className="block overflow-visible" aria-hidden="true">
            {ticks.map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="stroke-line-strong" strokeWidth="1" />
                <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-subtle text-[11px] tabular-nums">
                  {kgText(v)}
                </text>
              </g>
            ))}
            <text x={xy[0][0]} y={HEIGHT - 6} textAnchor="start" className="fill-subtle text-[11px]">
              {xLabel(first.t)}
            </text>
            <text x={xy[xy.length - 1][0]} y={HEIGHT - 6} textAnchor="end" className="fill-subtle text-[11px]">
              {xLabel(last.t)}
            </text>

            <path d={area} className="fill-brand" fillOpacity="0.1" />
            <path d={line} fill="none" className="stroke-brand" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

            {/* ค่าล่าสุด: จุดท้ายเส้น + ตัวเลข */}
            <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r="4" className="fill-brand stroke-ink" strokeWidth="2" />
            {active === null && (
              <text x={xy[xy.length - 1][0] - 8} y={xy[xy.length - 1][1] - 10} textAnchor="end" className="fill-fg stroke-ink text-xs font-semibold tabular-nums"
                strokeWidth="4"
                paintOrder="stroke"
              >
                {kgText(last.kg)} kg
              </text>
            )}

            {shown && (
              <>
                <line x1={ax} x2={ax} y1={PAD.top} y2={PAD.top + innerH} className="stroke-muted" strokeWidth="1" />
                <circle cx={ax} cy={ay} r="5" className="fill-brand stroke-ink" strokeWidth="2" />
              </>
            )}

            {/* พื้นที่รับเมาส์/นิ้ว ใหญ่กว่าเส้น */}
            <rect
              x={PAD.left - 12}
              y={0}
              width={innerW + 24}
              height={HEIGHT}
              fill="transparent"
              onPointerMove={pick}
              onPointerDown={pick}
              onPointerLeave={() => setActive(null)}
            />
          </svg>
        )}

        {shown && (
          <div
            className="pointer-events-none absolute -top-2 -translate-x-1/2 -translate-y-full rounded-sm border border-line-strong bg-surface-2 px-3 py-1.5 text-center text-xs whitespace-nowrap shadow-lg"
            style={{ left: tipLeft }}
          >
            <p className="text-muted">
              {dayText(shown.t)} {timeText(shown.t)}
            </p>
            <p className="font-display text-xl leading-tight text-fg">{kgText(shown.kg)} kg</p>
          </div>
        )}
      </div>

      <details className="text-sm">
        <summary className={`min-h-11 cursor-pointer py-2 text-muted hover:text-fg ${FOCUS_RING}`}>ดูเป็นตาราง</summary>
        <table className="w-full">
          <thead className="text-left text-xs text-subtle">
            <tr>
              <th className="py-1 font-normal">วันที่</th>
              <th className="py-1 text-right font-normal">kg</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {[...points].reverse().map((p, i) => (
              <tr key={`${p.t.getTime()}-${i}`}>
                <td className="py-2 text-muted">
                  {dayText(p.t)} {timeText(p.t)}
                </td>
                <td className="py-2 text-right tabular-nums">{kgText(p.kg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
