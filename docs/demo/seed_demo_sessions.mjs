// สร้างประวัติการฝึก "จำลอง" สำหรับ demo ผ่าน Session API (ไม่ใช้ SQL)
// ใช้: node docs/demo/seed_demo_sessions.mjs <programId> [--api http://127.0.0.1:8000]
// ต้องรัน backend ไว้ก่อน ดูรายละเอียดใน docs/demo/DEMO_DATA.md
//
// - สร้าง 5 session ตามตาราง SCHEDULE ด้านล่าง (วันที่ 1→2→3→1→2 ของโปรแกรม)
// - รอบที่ 2 น้ำหนักเพิ่มขึ้น เพื่อให้เห็น progression
// - ท่า Bodyweight (equipment_id 1) ไม่ใส่น้ำหนัก (actual_weight = null)
// - ถ้าโปรแกรมนี้มี session ในวันที่เหล่านี้อยู่แล้วจะหยุด ไม่สร้างซ้ำ

const args = process.argv.slice(2);
const programId = Number(args[0]);
const apiIndex = args.indexOf("--api");
const API = apiIndex >= 0 ? args[apiIndex + 1] : "http://127.0.0.1:8000";

if (!Number.isInteger(programId) || programId <= 0) {
  console.error("ใช้: node docs/demo/seed_demo_sessions.mjs <programId> [--api http://127.0.0.1:8000]");
  process.exit(1);
}

// วันที่ (เวลาไทย), วันของโปรแกรม, รอบ (รอบ 2 หนักขึ้น), เวลาเริ่ม-จบ
const SCHEDULE = [
  { date: "2026-11-30", day: 1, round: 1, start: "18:05:00", end: "18:58:00" },
  { date: "2026-12-02", day: 2, round: 1, start: "18:10:00", end: "19:02:00" },
  { date: "2026-12-04", day: 3, round: 1, start: "07:30:00", end: "08:21:00" },
  { date: "2026-12-07", day: 1, round: 2, start: "18:00:00", end: "18:55:00" },
  { date: "2026-12-09", day: 2, round: 2, start: "18:15:00", end: "19:06:00" },
];

// น้ำหนักเริ่มต้นต่อข้างของดัมเบล (kg) ตามกลุ่มกล้ามเนื้อ รอบ 2 บวกเพิ่ม 2 kg
const BASE_KG = { Legs: 12, Chest: 10, Back: 12, Shoulders: 8 };
const ROUND_STEP_KG = 2;

const SETS = {
  1: { reps: [8, 7, 6], rpe: [7.5, 8, 9], rir: [3, 2, 1] },
  2: { reps: [8, 8, 7], rpe: [7.5, 8, 8.5], rir: [3, 2, 1] },
};

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data?.detail ?? data)}`);
  return data;
}

const program = await call("GET", `/programs/${programId}`);
const exercises = new Map((await call("GET", "/exercises")).map((e) => [e.exercise_id, e]));
const existing = await call("GET", "/sessions");
const clash = existing.filter(
  (s) => s.program_id === programId && SCHEDULE.some((x) => x.date === s.session_date),
);
if (clash.length > 0) {
  console.error(
    `โปรแกรม ${programId} มี session วันที่ ${clash.map((s) => s.session_date).join(", ")} อยู่แล้ว — ไม่สร้างซ้ำ`,
  );
  process.exit(1);
}

for (const plan of SCHEDULE) {
  const items = program.exercises
    .filter((e) => e.day_order === plan.day)
    .sort((a, b) => a.exercise_order - b.exercise_order);
  if (items.length === 0) {
    console.warn(`ข้าม ${plan.date}: โปรแกรมไม่มีวันที่ ${plan.day}`);
    continue;
  }
  const pattern = SETS[plan.round];
  const sets = [];
  for (const item of items) {
    const exercise = exercises.get(item.exercise_id);
    const bodyweight = exercise?.equipment_id === 1;
    const base = BASE_KG[exercise?.muscle_group] ?? 6;
    for (let i = 0; i < item.target_sets; i += 1) {
      const k = Math.min(i, 2);
      const set = {
        exercise_id: item.exercise_id,
        program_exercise_id: item.program_exercise_id,
        set_number: i + 1,
        actual_reps: pattern.reps[k],
        rpe: pattern.rpe[k],
        rir: pattern.rir[k],
      };
      if (!bodyweight) set.actual_weight = base + (plan.round - 1) * ROUND_STEP_KG;
      if (i < item.target_sets - 1) set.actual_rest_seconds = item.target_rest_seconds ?? 120;
      sets.push(set);
    }
  }
  const created = await call("POST", "/sessions", {
    session_date: plan.date,
    program_id: programId,
    start_time: `${plan.date}T${plan.start}`,
    end_time: `${plan.date}T${plan.end}`,
    sets,
  });
  console.log(`สร้าง session ${created.session_id}: ${plan.date} วันที่ ${plan.day} (${created.sets.length} set)`);
}
console.log("เสร็จ — ข้อมูลนี้เป็นข้อมูลจำลองสำหรับ demo");
