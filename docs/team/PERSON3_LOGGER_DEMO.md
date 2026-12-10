# คนที่ 3 — Workout Logger, History, Demo Data และ Presentation

> **ถึง AI agent:** อ่าน [AGENTS.md](../../AGENTS.md) และ
> [FRONTEND_SHARED.md](FRONTEND_SHARED.md) ให้ครบก่อน แล้วทำตาม step ด้านล่างทีละขั้น
> จบแต่ละ step ให้ทดสอบในเบราว์เซอร์จริงตาม "ตรวจรับ" แล้ว commit
> ห้ามแก้ `backend/` และห้ามแก้หน้าของคนที่ 2 ถ้าข้อมูลไม่พอให้ถามผู้ใช้ รายงานเป็นภาษาไทย

ตรงกับ Roadmap: Task 4.4 Workout Logger (+ ส่วนหนึ่งของ 4.5), 6.2 Demo Data, 6.3 Demo Scenario

## Step 0 — ระหว่างรอคนที่ 2 push โครง frontend (~1 ชม.แรก)

1. Setup backend + Node.js ตาม FRONTEND_SHARED ข้อ 3.1–3.2
2. เปิด Swagger http://127.0.0.1:8000/docs (login + กด Authorize ก่อน ดู `LOGIN_SETUP.md`) ลองยิง Session API ด้วยมือให้เข้าใจ:
   - สร้างโปรแกรมทดสอบ (ดูตัวอย่าง body ในไฟล์ [คนที่ 2](PERSON2_ONBOARDING_PROGRAM.md#step-3--หน้า-programs-programs))
   - `POST /sessions` ด้วย `{"session_date": "2026-12-08", "program_id": <id>, "start_time": "2026-12-08T18:00:00"}`
   - `POST /sessions/{id}/sets` ด้วย
     `{"sets": [{"exercise_id": <id>, "program_exercise_id": <id>, "set_number": 1, "actual_reps": 10, "actual_weight": 12.5, "rpe": 8, "rir": 2}]}`
   - ลองส่ง `set_number` ซ้ำ → ต้องได้ 409; ส่ง `actual_weight: "12.5"` (string) → 422
3. เริ่มร่าง `docs/demo/DEMO_SCRIPT.md` (Step 5) ได้เลย ไม่ต้องรอโค้ด
4. เมื่อคนที่ 2 แจ้ง: `git checkout main && git pull origin main` → `cd frontend && npm install`
   → `git checkout -b feat/logger`

## Step 1 — `src/api/sessions.js`

```js
import { api } from "./client";
export const listSessions = () => api("/sessions");
export const getSession = (id) => api(`/sessions/${id}`);
export const createSession = (body) => api("/sessions", { method: "POST", body });
export const addSets = (id, sets) => api(`/sessions/${id}/sets`, { method: "POST", body: { sets } });
export const patchSession = (id, changes) => api(`/sessions/${id}`, { method: "PATCH", body: changes });
export const patchSet = (id, setId, changes) =>
  api(`/sessions/${id}/sets/${setId}`, { method: "PATCH", body: changes });
export const deleteSet = (id, setId) => api(`/sessions/${id}/sets/${setId}`, { method: "DELETE" });
export const deleteSession = (id) => api(`/sessions/${id}?confirm=true`, { method: "DELETE" });
```
อ่านโปรแกรม/ชื่อท่าด้วย `api("/programs/<id>")` และ `api("/exercises")`
(หรือ import จาก `api/programs.js`, `api/equipment.js` ของคนที่ 2 ถ้ามีแล้ว — ห้ามแก้ไฟล์เหล่านั้น)

## Step 2 — หน้า Workout Logger (`/logger?programId=<id>&day=<n>`)

แก้ไฟล์ placeholder `src/pages/Logger.jsx` ที่คนที่ 2 สร้างไว้

**โหลดข้อมูล:** อ่าน `programId`, `day` จาก `useSearchParams()` →
`GET /programs/{programId}` → เลือกเฉพาะ `exercises` ที่ `day_order === Number(day)`
+ `GET /exercises` เพื่อชื่อท่า

**เริ่ม session:** ปุ่มใหญ่ "เริ่มฝึก" → `POST /sessions`
`{session_date: localDate(), program_id: Number(programId), start_time: localDateTime()}`
(ใช้ helper ใน `lib/format.js` — **ห้ามใช้ `toISOString()`**) → เก็บ `session_id` ใน state
และใส่ใน URL (`&sessionId=<id>`) เพื่อ refresh แล้วไม่สร้าง session ซ้ำ:
ถ้ามี `sessionId` ใน URL ให้ `GET /sessions/{id}` แทนการสร้างใหม่

**ระหว่างฝึก:** การ์ดแต่ละท่า (เรียงตาม `exercise_order`)
- หัวการ์ด: ชื่อท่า + เป้าหมาย `target_sets` × `rep_min`–`rep_max`, RPE, เวลาพัก,
  น้ำหนักเป้าหมาย (`null` → "ครั้งแรก — เลือกน้ำหนักเอง")
- ตาราง set ที่บันทึกแล้วของท่านี้ (filter `sets` ด้วย `program_exercise_id`)
- แถวกรอก set ถัดไป: น้ำหนัก (kg, เว้นว่างได้ — ท่า bodyweight), reps (ต้องมี),
  RPE (1–10, ทีละ 0.5), RIR (0–5), พัก (วินาที, เว้นว่างได้) + ปุ่ม "บันทึก set"
  - `set_number` = `set_number` **สูงสุด**ของ `program_exercise_id` นี้ที่มีแล้ว + 1 (ยังไม่มีเลย = 1)
    **ห้ามใช้จำนวน set + 1:** ถ้าบันทึก set 1,2,3 แล้วลบ set 2 จะเหลือ 2 set → ได้เลข 3 ซึ่งซ้ำ → 409
    ```js
    const next = Math.max(0, ...sets.filter((s) => s.program_exercise_id === peId).map((s) => s.set_number)) + 1;
    ```
  - ส่ง `POST /sessions/{id}/sets` ด้วย `[{exercise_id, program_exercise_id, set_number,
    actual_reps, actual_weight?, rpe?, rir?, actual_rest_seconds?}]`
  - ช่องว่าง = **ไม่ส่ง field นั้น** ห้ามส่ง `0` แทน; ตัวเลขต้องเป็น `Number(...)` ไม่ใช่ string
  - response คือ session detail ทั้งก้อน → ใช้แทน state เดิมได้เลย
  - เติมค่าน้ำหนัก/reps ของ set ก่อนหน้าให้อัตโนมัติ เพื่อกรอกเร็ว
- แสดง "ครบ X/target_sets set" ต่อท่า
- (ถ้ามีเวลา) ตัวจับเวลาพักนับถอยหลังจาก `target_rest_seconds` หลังกดบันทึก set

**แก้/ลบ set:** แต่ละแถวมีปุ่มแก้ (→ `PATCH /sessions/{id}/sets/{set_log_id}` ส่งเฉพาะช่องที่เปลี่ยน)
และปุ่มลบ (→ `DELETE`, ได้ 204 แล้วโหลด session ใหม่)

**จบการฝึก:** ปุ่ม "จบการฝึก" → `PATCH /sessions/{id}` `{end_time: localDateTime()}`
→ ไป `/history/<id>`

**Error:** 409 → "set ที่ X ของท่านี้มีอยู่แล้ว" แล้วโหลด session ใหม่; 422/503 แสดง detail

**ตรวจรับ:**
- จากหน้า Program View กด "เริ่มฝึกวันนี้" → เห็นเฉพาะท่าของวันนั้น
- บันทึก 3 set ของท่าแรก (มีทั้งแบบใส่น้ำหนักและเว้นว่าง) → ตรวจใน Swagger
  `GET /sessions/{id}` ค่าตรง, น้ำหนักว่างเป็น `null` ไม่ใช่ `"0.00"`
- refresh หน้ากลางคัน ไม่เกิด session ใหม่ซ้ำ
- จบการฝึกแล้ว `end_time` มีค่า และเป็นเวลาไทยที่ถูกต้อง

## Step 3 — History (`/history`) และ Session Detail (`/history/:sessionId`)

- `/history`: `GET /sessions` → รายการ (วันที่, ชื่อโปรแกรมถ้ามี `program_id`,
  ระยะเวลาจาก start/end) → คลิกเข้า detail
- `/history/:sessionId`: `GET /sessions/{id}` → จัดกลุ่ม set ตามท่า, แสดงน้ำหนัก × reps, RPE, RIR
  - สรุปง่าย ๆ: จำนวน set ทั้งหมด และ volume รวม = Σ(น้ำหนัก × reps) **เฉพาะ set ที่มีน้ำหนัก**
    (ระบุบนหน้าจอว่าไม่รวมท่า bodyweight) — เป็นการแสดงผลเท่านั้น ไม่ใช่ Task 3.4
  - แก้ set ได้ (PATCH) และปุ่ม "ลบ session นี้" → **ต้องมี dialog ยืนยัน**
    ("ลบถาวร กู้คืนไม่ได้") → `DELETE /sessions/{id}?confirm=true` → กลับ `/history`
  - ปุ่ม "ฝึกต่อ" → `/logger?programId=..&day=..&sessionId=..` (ถ้าต้องการ day ให้ใช้ day ของ
    program_exercise ใน set แรก)

**ตรวจรับ:** ลบ session ทดสอบได้, กดยกเลิกใน dialog แล้วไม่ถูกลบ, history ว่างแสดงข้อความ

## Step 4 — Demo data (วัน 2 เช้า)

เป้าหมาย: เปิด demo แล้วมีประวัติให้ดูสมจริง ไม่ใช่หน้าว่าง
- ใช้แอปเอง (หรือ Swagger) บันทึก session ย้อนหลัง 2–3 ครั้งของโปรแกรมที่ generate จริง
  โดยตั้ง `session_date` ย้อนหลัง เช่น 1 และ 3 วันก่อน (ส่ง `start_time` วันเดียวกับ `session_date`)
  ให้น้ำหนักค่อย ๆ เพิ่มเพื่อให้เห็น progression
- **ห้ามรัน baseline SQL เพื่อล้างข้อมูล** ถ้าจะลบให้ลบทีละ session ผ่านแอป/API
- จดไว้ใน `docs/demo/DEMO_DATA.md`: ข้อมูลอะไรถูกสร้าง วิธีสร้างซ้ำบนเครื่องที่ใช้ demo
  และระบุชัดว่าเป็นข้อมูลจำลอง
- **ตกลงกับทีมว่าจะ demo จากเครื่องไหน** แล้วเตรียมข้อมูลบนเครื่องนั้น
  (ฐานข้อมูลของแต่ละเครื่องไม่ sync กันผ่าน git)

## Step 5 — สคริปต์ demo และสไลด์

`docs/demo/DEMO_SCRIPT.md` — เรื่องเล่า ~5–7 นาที:
1. ปัญหา: มือใหม่ไม่รู้จะเล่นอะไร มีอุปกรณ์จำกัด
2. Onboarding: Beginner / Build muscle / Home / 3 วัน / 60 นาที, อุปกรณ์ Bodyweight + Dumbbell
3. สร้างโปรแกรม: เลือก "ให้ระบบเลือกให้" → ได้ร่าง → โชว์การปรับวัน (เช่นเปลี่ยนเป็นส่วนล่าง)
   และโหมด "กำหนดเองแต่ละวัน" → กด "ใช้ตารางนี้" → อธิบายกฎ (split ตามจำนวนวัน, จำนวนท่าตามเวลา,
   sets/reps ตามระดับและจำนวนวัน, พักตามเป้าหมาย, กรองท่าตามอุปกรณ์และระดับ) — ดู FRONTEND_SHARED ข้อ 7 และถามคนที่ 1
4. เริ่มฝึกวันที่ 1 → บันทึก set สด 1–2 set
5. ดูประวัติ + ข้อมูลย้อนหลังที่เตรียมไว้
6. แผนต่อไป: AI generation (Gemini), Statistics (1RM/Volume), Auto-regulation ด้วย RPE/RIR,
   สมัครสมาชิก, Deploy
   (demo มี login 2 บัญชีแล้ว: โชว์สลับ `ajgas` ↔ `ping` ว่าข้อมูลแยกกันตาม `user_id`)
- เตรียม **แผนสำรอง**: screenshot/วิดีโอสั้นของ flow ทั้งหมด เผื่อเครื่องหรือ MySQL มีปัญหา
- สไลด์ (เครื่องมืออะไรก็ได้): ปัญหา → solution → architecture
  (React → FastAPI → MySQL, 11 ตาราง, 301 ท่า, 22 อุปกรณ์) → demo → แผนต่อไป

## Step 6 — ส่งงาน

1. ทดสอบ flow เต็มร่วมกับทีม (Mini E2E): Onboarding → สร้างร่าง → บันทึก → เริ่มฝึก → Log set →
   ตรวจใน MySQL:
   ```sql
   SELECT * FROM workout_sessions ORDER BY session_id DESC LIMIT 1;
   SELECT * FROM set_logs WHERE session_id = <id>;
   ```
2. `npm run build` ผ่าน
3. เพิ่มบันทึกใน `docs/CHANGELOG.md` (ส่วนบนสุด): หน้าที่ทำ + สิ่งที่ทดสอบจริง
4. PR → review → merge
