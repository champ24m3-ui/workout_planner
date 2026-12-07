# Frontend Demo Plan — ส่วนกลาง (คนที่ 2 และ 3 อ่านก่อน)

วันที่วางแผน: 2026-12-07 · เป้าหมาย: **Demo ภายใน 1–2 วัน**
ผู้อนุมัติขอบเขต: คนที่ 1 (เจ้าของ backend) — ไฟล์นี้คือขอบเขต Phase 4
ที่ตกลงแล้วสำหรับ demo ตามกฎ AGENTS.md "Agree on the next task's API scope"

> **ถึง AI agent ที่อ่านไฟล์นี้:** อ่าน [AGENTS.md](../../AGENTS.md) ก่อน แล้วอ่านไฟล์นี้
> ทั้งไฟล์ จากนั้นอ่านไฟล์งานของคนที่คุณช่วยอยู่:
> [คนที่ 2](PERSON2_ONBOARDING_PROGRAM.md) หรือ [คนที่ 3](PERSON3_LOGGER_DEMO.md)
> ทำเฉพาะงานในไฟล์ของคนนั้น ถ้าข้อมูลไม่พอให้ถามผู้ใช้ก่อน รายงานผลเป็นภาษาไทย

## 1. ภาพรวมทีม

| คน | หน้าที่ | ทำงานในโฟลเดอร์ |
| --- | --- | --- |
| คนที่ 1 | Backend + Program Generator (`POST /programs/generate`) | `backend/` |
| คนที่ 2 | Setup frontend, Onboarding (Profile + Equipment), Program View, Dashboard | `frontend/` (ไฟล์ตามข้อ 4) |
| คนที่ 3 | Workout Logger, History, ข้อมูลและสคริปต์ Demo, สไลด์ | `frontend/` (ไฟล์ตามข้อ 4), `docs/demo/` |

**Flow ที่จะโชว์ใน demo:**
Onboarding (Beginner, เลือกอุปกรณ์) → กดสร้างโปรแกรม → ดูตารางแต่ละวัน →
กด "เริ่มฝึกวันนี้" → บันทึก set (น้ำหนัก/reps/RPE/RIR/พัก) → จบการฝึก → ดูประวัติ

**ไม่ทำใน demo** (ใส่ในสไลด์ "แผนต่อไป"): AI generation, Statistics (1RM/Volume),
Auto-regulation, Login/สมัครสมาชิก, deploy ขึ้น server, Preferences (favorite/excluded)

## 2. กฎสำคัญ (ห้ามละเมิด)

1. **ห้ามแก้ไฟล์ใน `backend/`, `database/`, ไฟล์ `.sql`** — ของคนที่ 1 ถ้าต้องการ
   API เพิ่มหรือเจอบั๊ก backend ให้แจ้งคนที่ 1
2. **ห้ามรัน `database/Project_add_Equipment.sql` กับฐานข้อมูลที่มีข้อมูลอยู่แล้ว**
   ไฟล์นี้ขึ้นต้นด้วย `DROP DATABASE` (ดู [TEAM_SETUP.md](../TEAM_SETUP.md))
3. **ห้าม commit** `backend/.env`, `node_modules/`, `frontend/dist/`
4. แก้เฉพาะไฟล์ที่เป็นของตัวเองตามข้อ 4 เพื่อไม่ให้ git conflict
5. ระบบมีผู้ใช้เดียว (demo user `demo@gmail.com`) ไม่มี login — ไม่ต้องทำหน้า login
6. เสร็จงานแล้วเพิ่มบันทึกสั้น ๆ ใน [docs/CHANGELOG.md](../CHANGELOG.md)
   (ส่วนบนสุด ระบุวันที่ ชื่อหน้า และวิธีที่ทดสอบจริง)

## 3. Setup เครื่อง (ทั้งคนที่ 2 และ 3)

### 3.1 Backend (ต้องรันได้ก่อนทำ frontend)
ทำตาม [TEAM_SETUP.md](../TEAM_SETUP.md) ทีละขั้น (Python 3.13, MySQL 8.0.16+,
สร้าง `.venv` ของเครื่องตัวเอง, `backend/.env` ของเครื่องตัวเอง, import ฐานข้อมูลเฉพาะ
เครื่องที่ยังไม่มีฐาน `smart_workout_planner`) จากนั้นรัน backend จาก root ของ repo:
```
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```
เปิด http://127.0.0.1:8000/docs (Swagger) → ลอง `GET /health/db` ต้องได้ `connected`
และ `GET /profile` ต้องได้ข้อมูล demo

### 3.2 Node.js
ติดตั้ง **Node.js 22 LTS ขึ้นไป** จาก https://nodejs.org แล้วเช็ก `node -v` และ `npm -v`

### 3.3 รัน frontend (หลังคนที่ 2 push โครง `frontend/` แล้ว)
```
cd frontend
npm install
npm run dev
```
เปิด http://localhost:5173 — ต้องรัน backend (ข้อ 3.1) ค้างไว้อีกหน้าต่างหนึ่ง

## 4. โครงสร้าง `frontend/` และเจ้าของไฟล์

Stack: **Vite + React (JavaScript, ไม่ใช้ TypeScript) + Tailwind CSS v4 + react-router-dom**

```text
frontend/
  package.json, vite.config.js, index.html     # คนที่ 2 (setup)
  src/
    main.jsx, App.jsx, index.css               # คนที่ 2 (คนที่ 3 เพิ่ม route ของตัวเองใน App.jsx ได้)
    api/client.js                              # คนที่ 2 — fetch wrapper กลาง
    api/profile.js, api/equipment.js,
    api/programs.js                            # คนที่ 2
    api/sessions.js                            # คนที่ 3
    lib/format.js                              # คนที่ 2 — helper วันที่/ตัวเลข (ข้อ 6)
    components/                                # ของใครของมัน ตั้งชื่อไม่ซ้ำกัน
    pages/Onboarding.jsx, Programs.jsx,
         ProgramView.jsx, Dashboard.jsx        # คนที่ 2
    pages/Logger.jsx, History.jsx,
         SessionDetail.jsx                     # คนที่ 3
```

**Routes ที่ตกลงกัน** (ใช้ส่งต่องานระหว่างคน):

| Path | หน้า | เจ้าของ |
| --- | --- | --- |
| `/` | Dashboard | คนที่ 2 |
| `/onboarding` | Profile + Equipment | คนที่ 2 |
| `/programs` | รายการโปรแกรม | คนที่ 2 |
| `/programs/:programId` | ตารางฝึกแต่ละวัน | คนที่ 2 |
| `/logger?programId=<id>&day=<day_order>` | บันทึกการฝึกของวันนั้น | คนที่ 3 |
| `/logger` (ไม่มี query) | บันทึกแบบอิสระ ไม่ผูกโปรแกรม (ถ้ามีเวลา) | คนที่ 3 |
| `/history` | รายการ session | คนที่ 3 |
| `/history/:sessionId` | รายละเอียด session / แก้ไข / ลบ | คนที่ 3 |

**Proxy:** frontend เรียก API ด้วย prefix `/api` เสมอ เช่น `fetch("/api/profile")`
Vite จะ proxy ไปที่ `http://127.0.0.1:8000/profile` (ตัด `/api` ออก) จึงไม่ต้องตั้ง CORS
และ path ของหน้าเว็บ (`/programs`) ไม่ชนกับ path ของ API

## 5. API cheat sheet (backend ที่มีอยู่แล้ว)

รายละเอียดเต็มดูที่ Swagger `/docs` หรือ [BACKEND_SPEC.md](../BACKEND_SPEC.md)
ทุก route ใช้ demo user อัตโนมัติ ไม่ต้องส่ง user_id

### Profile
| Method | Path | Body / หมายเหตุ |
| --- | --- | --- |
| GET | `/profile` | 404 ถ้ายังไม่มี profile |
| PATCH | `/profile` | ส่งเฉพาะ field ที่แก้ ถ้ายังไม่มี profile ต้องส่งครบ 5 field |

Field และค่าที่รับ (ต้องสะกดตรงทุกตัวอักษร):
- `fitness_level`: `"Beginner"` · `"Intermediate"` · `"Advanced"`
- `primary_goal`: `"Build muscle"` · `"Lose fat"` · `"General fitness"`
- `workout_location`: `"Home"` · `"Gym"`
- `days_per_week`: integer 1–7
- `minutes_per_session`: integer > 0

### Equipment & Exercises
| Method | Path | หมายเหตุ |
| --- | --- | --- |
| GET | `/equipment` | อุปกรณ์ทั้งหมด 22 ชิ้น `{equipment_id, equipment_name, category}` |
| GET | `/user-equipment` | อุปกรณ์ที่ผู้ใช้เลือกไว้ |
| PATCH | `/user-equipment` | **ส่งเป็นส่วนต่าง** `{"add_equipment_ids":[..], "remove_equipment_ids":[..]}` |
| GET | `/exercises` | ท่าทั้งหมด (ใช้ map `exercise_id` → ชื่อท่า) |
| GET | `/exercises/eligible` | ท่าที่อุปกรณ์ที่เลือกรองรับ |

PATCH `/user-equipment`: ห้ามส่งทั้งสอง list ว่าง (422), ห้ามมี id ซ้ำ หรืออยู่ทั้งสอง list
Bodyweight **ไม่ถูกเลือกอัตโนมัติ** ต้องเลือกเองเหมือนอุปกรณ์อื่น

### Programs
| Method | Path | หมายเหตุ |
| --- | --- | --- |
| GET | `/programs` | รายการ header เรียงใหม่สุดก่อน |
| GET | `/programs/{id}` | header + `exercises[]` เรียงตาม `day_order`, `exercise_order` |
| POST | `/programs` | สร้างโปรแกรมเอง (ใช้ทดสอบระหว่างรอ generator) |
| POST | `/programs/generate` | **คนที่ 1 กำลังทำ** — ดูข้อ 7 |

แต่ละ item ใน `exercises[]`: `program_exercise_id, exercise_id, day_order, exercise_order,
target_sets, rep_min, rep_max, target_weight, target_rpe, target_rest_seconds`
**ไม่มีชื่อท่า** → โหลด `GET /exercises` ครั้งเดียวแล้ว map ด้วย `exercise_id`

### Sessions & Sets
| Method | Path | หมายเหตุ |
| --- | --- | --- |
| GET | `/sessions` | รายการ header เรียงวันที่ใหม่สุดก่อน |
| GET | `/sessions/{id}` | header + `sets[]` |
| POST | `/sessions` | `{session_date, program_id?, start_time?, end_time?, sets?: [...]}` → 201 |
| POST | `/sessions/{id}/sets` | `{"sets": [ ...อย่างน้อย 1... ]}` เพิ่ม set → 201 |
| PATCH | `/sessions/{id}` | แก้ header เช่นใส่ `end_time` ตอนจบการฝึก |
| PATCH | `/sessions/{id}/sets/{set_log_id}` | แก้เฉพาะ field ที่ส่ง |
| DELETE | `/sessions/{id}/sets/{set_log_id}` | ลบ set เดียว → 204 |
| DELETE | `/sessions/{id}?confirm=true` | ลบทั้ง session ถาวร → 204 (**ต้องมี dialog ยืนยันก่อน**) |

Set fields: `exercise_id` (ต้องมี), `program_exercise_id` (ใส่เมื่อเป็นท่าตามโปรแกรม),
`set_number` (ต้องมี), `actual_reps` (ต้องมี, ≥0), `actual_weight` (kg), `rpe` (1–10),
`rir` (≥0), `actual_rest_seconds`, `completed` (default true)

## 6. กับดักที่ต้องรู้ (agent ต้องทำตาม)

1. **ตัวเลขทศนิยม:** response ส่ง `target_weight`, `target_rpe`, `actual_weight`, `rpe`
   เป็น **string** เช่น `"72.50"` หรือ `null` → แปลงด้วย `Number()` ตอนแสดงผล
   แต่ request ต้องส่งเป็น **JSON number** (`72.5`) ห้ามส่ง string → ไม่งั้นได้ 422
   ช่องที่ผู้ใช้เว้นว่าง ให้ไม่ส่ง field นั้น หรือส่ง `null` ห้ามแปลงเป็น `0`
2. **เวลา:** `start_time`/`end_time` ต้องเป็นเวลาท้องถิ่นไทยรูปแบบ
   `YYYY-MM-DDTHH:MM:SS` **ห้ามมี `Z` หรือ `+07:00`** และ**ห้ามใช้ `toISOString()`**
   (ได้เวลา UTC) ใช้ helper ใน `lib/format.js`:
   ```js
   const pad = (n) => String(n).padStart(2, "0");
   export const localDate = (d = new Date()) =>
     `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
   export const localDateTime = (d = new Date()) =>
     `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
   ```
   `start_time` ต้องเป็นวันเดียวกับ `session_date`
3. **`target_weight = null`** หมายถึงยังไม่รู้น้ำหนักครั้งแรก แสดงว่า
   "ครั้งแรก — เลือกน้ำหนักเอง" ห้ามแสดงเป็น 0
4. **set_number ซ้ำ = 409:** ท่าเดียวกันในโปรแกรม (`program_exercise_id` เดียวกัน)
   ห้ามมี `set_number` ซ้ำใน session เดียว คำนวณเลข set ถัดไปจาก sets ที่มีอยู่แล้ว
5. **Error format:** 422 อาจได้ `detail` เป็น array (`[{loc, msg, type}]`) หรือ object
   (`{message, ...}`) หรือ string; 404/409/503 ได้ `detail` เป็น string
   → `api/client.js` ต้องแปลงทุกแบบเป็นข้อความอ่านได้ แล้วแสดงบนหน้าจอ
6. **DELETE ได้ 204 ไม่มี body** → อย่าเรียก `response.json()`
7. แสดงสถานะ loading / error / ว่าง (empty) ทุกหน้า

ตัวอย่าง `src/api/client.js` (คนที่ 2 สร้าง):
```js
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function describe(detail) {
  if (!detail) return "เกิดข้อผิดพลาด";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((e) => `${(e.loc || []).join(".")}: ${e.msg}`).join("; ");
  return detail.message || JSON.stringify(detail);
}
export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, describe(data?.detail));
  return data;
}
```

## 7. Program Generator (คนที่ 1 — contract ยังรอยืนยัน)

คนที่ 1 กำลังทำ `POST /programs/generate` คาดว่าจะ:
- รับ body ว่าง `{}` หรือ `{"program_name": "...", "start_date": "YYYY-MM-DD"}`
- ตอบ **201 ในรูปแบบเดียวกับ `GET /programs/{id}`** (ProgramDetail)
- 404 ถ้ายังไม่มี profile, 422 ถ้า profile ไม่ครบ หรือไม่มีอุปกรณ์/ท่าที่เล่นได้

**ระหว่างที่ยังไม่เสร็จ:** ปุ่มสร้างโปรแกรมให้เรียก endpoint นี้ ถ้าได้ 404/405
ให้แสดงข้อความ "ระบบสร้างโปรแกรมยังไม่พร้อม" และใช้โปรแกรมทดสอบที่สร้างผ่าน
Swagger `POST /programs` แทน (ตัวอย่าง body อยู่ในไฟล์ของคนที่ 2)
ถ้า contract จริงต่างจากนี้ คนที่ 1 จะแก้ไฟล์นี้และแจ้งในกลุ่ม

## 8. Git workflow (สำหรับคนที่เพิ่งเคยทำทีม)

```
git checkout main
git pull origin main                 # ทุกครั้งก่อนเริ่มงาน
git checkout -b feat/<ชื่องาน>        # เช่น feat/onboarding, feat/logger
# ... ทำงาน ...
git add <ไฟล์ที่แก้>                  # อย่าใช้ git add . ถ้าไม่แน่ใจ
git commit -m "Add onboarding page"
git push -u origin feat/<ชื่องาน>
```
แล้วเปิด Pull Request บน GitHub ให้อีกคนกด review แล้ว merge เข้า `main`
commit เล็ก ๆ บ่อย ๆ ดีกว่าก้อนใหญ่ทีเดียว
ถ้า conflict ใน `App.jsx` ให้เก็บ route ของทั้งสองฝั่งไว้

## 9. ไทม์ไลน์

| ช่วงเวลา | คนที่ 1 | คนที่ 2 | คนที่ 3 |
| --- | --- | --- | --- |
| วัน 1 เช้า | Generator + tests | Setup frontend → **push ภายใน ~1 ชม.** → Onboarding | Setup backend/Node, ศึกษา Swagger, ร่างสคริปต์ demo → pull แล้วเริ่ม Logger |
| วัน 1 บ่าย | ต่อ generator กับ frontend | Program View + ปุ่มสร้างโปรแกรม | Logger บันทึก set |
| วัน 1 เย็น | **Mini E2E ร่วมกัน:** Onboarding → Generate → เริ่มฝึก → Log set → ตรวจ MySQL | | |
| วัน 2 เช้า | แก้บั๊ก backend | Dashboard, เก็บงาน UI | History + ลบ/แก้ไข, ข้อมูล demo |
| วัน 2 บ่าย | ซ้อม demo ทั้งทีม | | สไลด์ + คุมสคริปต์ demo |
