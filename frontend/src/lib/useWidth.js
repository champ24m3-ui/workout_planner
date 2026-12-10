// ความกว้างจริงของกล่อง (ใช้วาด SVG ให้ตัวหนังสือในกราฟไม่ยืดตามจอ)
// callback ref: เริ่มวัดตอนกล่องโผล่จริง แม้จะ render ทีหลัง
import { useEffect, useState } from "react";

export function useWidth() {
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
