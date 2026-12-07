# คนที่ 2 — Frontend Setup, Onboarding, Program View, Dashboard

> **ถึง AI agent:** อ่าน [AGENTS.md](../../AGENTS.md) และ
> [FRONTEND_SHARED.md](FRONTEND_SHARED.md) ให้ครบก่อน แล้วทำตาม step ด้านล่างทีละขั้น
> จบแต่ละ step ให้ทดสอบในเบราว์เซอร์จริงตาม "ตรวจรับ" แล้ว commit
> ห้ามแก้ `backend/` ถ้าข้อมูลไม่พอให้ถามผู้ใช้ รายงานเป็นภาษาไทย

ตรงกับ Roadmap: Task 4.1 Onboarding, 4.2 Dashboard, 4.3 Program View (+ ส่วนหนึ่งของ 4.5)

## Step 0 — Setup frontend (ทำก่อนสุด แล้ว push เร็วที่สุด เพราะคนที่ 3 รออยู่)

1. ติดตั้งตาม FRONTEND_SHARED ข้อ 3 (backend ต้องรันได้)
2. จาก root ของ repo:
   ```
   npm create vite@latest frontend -- --template react
   cd frontend
   npm install
   npm install react-router-dom tailwindcss @tailwindcss/vite
   ```
3. `frontend/vite.config.js`:
   ```js
   import { defineConfig } from "vite";
   import react from "@vitejs/plugin-react";
   import tailwindcss from "@tailwindcss/vite";

   export default defineConfig({
     plugins: [react(), tailwindcss()],
     server: {
       proxy: {
         "/api": {
           target: "http://127.0.0.1:8000",
           changeOrigin: true,
           rewrite: (path) => path.replace(/^\/api/, ""),
         },
       },
     },
   });
   ```
4. `src/index.css` เหลือบรรทัดเดียว: `@import "tailwindcss";` และลบ `App.css` / โลโก้ตัวอย่าง
5. สร้าง `src/api/client.js` และ `src/lib/format.js` ตามโค้ดใน FRONTEND_SHARED ข้อ 6
6. `src/App.jsx`: ใช้ `BrowserRouter` + layout มี navbar ลิงก์ Dashboard / Onboarding /
   Programs / History และสร้าง route ครบตามตารางใน FRONTEND_SHARED ข้อ 4
   - หน้าของคนที่ 3 (`Logger`, `History`, `SessionDetail`) ให้สร้างไฟล์ placeholder
     ที่ return `<div>TODO (คนที่ 3)</div>` ไว้ก่อน เพื่อให้ route ใช้ได้และคนที่ 3 แก้ไฟล์ตัวเองได้เลย
   - เน้นใช้งานบนมือถือได้ (container กว้างไม่เกิน `max-w-3xl`, ปุ่มใหญ่พอกด)
7. ตรวจว่า `.gitignore` ไม่ commit `node_modules/` และ `dist/`
   (Vite สร้าง `frontend/.gitignore` ให้แล้ว — เช็กว่ามี)
8. เปิด PR `feat/frontend-setup` → merge → **แจ้งคนที่ 3 ว่า pull ได้แล้ว**

**ตรวจรับ:** `npm run dev` เปิด http://localhost:5173 เห็น navbar กดเปลี่ยนหน้าได้ทุก route
และใน console เรียก `fetch("/api/health").then(r => r.json())` ได้ `{status: "ok"}`

## Step 1 — API modules ของตัวเอง

`src/api/profile.js`, `src/api/equipment.js`, `src/api/programs.js` เช่น
```js
import { api } from "./client";
export const getProfile = () => api("/profile");
export const patchProfile = (changes) => api("/profile", { method: "PATCH", body: changes });
```
ครบทุก route ที่ใช้: profile (GET/PATCH), equipment (`/equipment`, `/user-equipment`
GET/PATCH, `/exercises`, `/exercises/eligible`), programs (GET list, GET detail, POST, POST `/programs/generate/preview`)

## Step 2 — หน้า Onboarding (`/onboarding`)

**ส่วนที่ 1: Profile** — form 5 ช่อง
- `fitness_level`, `primary_goal`, `workout_location` เป็นตัวเลือก (radio/ปุ่มกด)
  แสดงข้อความไทยได้ แต่ค่าที่ส่งต้องเป็นภาษาอังกฤษตรงตาม FRONTEND_SHARED ข้อ 5
- `days_per_week` 1–7, `minutes_per_session` (เช่น 30/45/60/90 หรือพิมพ์เอง)
- โหลดค่าเดิมจาก `GET /profile` (ถ้า 404 = ยังไม่มี → ฟอร์มว่าง และต้องส่งครบ 5 ช่อง)
- กดบันทึก → `PATCH /profile` ส่งเฉพาะช่องที่เปลี่ยน (หรือครบ 5 ช่องถ้ายังไม่มี profile)

**ส่วนที่ 2: Equipment** — checklist อุปกรณ์ 22 ชิ้น จัดกลุ่มตาม `category`
- โหลด `GET /equipment` + `GET /user-equipment` แล้วติ๊กตามที่เลือกไว้
- **ปุ่มตั้งค่าเร็วตาม location** (ข้อตกลงทีม):
  - เลือก **Gym** → ติ๊กทุกชิ้นให้ก่อน แล้วผู้ใช้เอาออกเองได้
  - เลือก **Home** → ติ๊กเฉพาะ `Bodyweight` แล้วผู้ใช้เพิ่มเองได้
  - เป็นแค่การติ๊กบนหน้าจอ ยังไม่บันทึกจนกดปุ่มบันทึก
- กดบันทึก → คำนวณส่วนต่างจากค่าที่โหลดมา:
  `add = selected − original`, `remove = original − selected`
  ถ้าทั้งคู่ว่าง ไม่ต้องเรียก API (ไม่งั้นได้ 422)
  ถ้าไม่ว่าง → `PATCH /user-equipment` แล้วใช้ response เป็นค่า original ใหม่
- แสดงจำนวนท่าที่เล่นได้จาก `GET /exercises/eligible` (เช่น "เล่นได้ 92 ท่า")
  ถ้าเป็น 0 ให้เตือนว่าต้องเลือกอุปกรณ์อย่างน้อย 1 ชิ้น

**ปุ่มท้ายหน้า:** "บันทึกและสร้างโปรแกรม" → บันทึกทั้งสองส่วน → ไป `/programs`

**ตรวจรับ:**
- แก้ profile แล้ว refresh หน้า ค่ายังอยู่ (ตรวจใน Swagger `GET /profile` ด้วย)
- กด Gym ติ๊กครบ 22, เอาออก 2 ชิ้น, บันทึก → `GET /user-equipment` ได้ 20 ชิ้น
- กลับไปเป็นค่า demo เดิม (Bodyweight + Dumbbell) ก่อนส่งงาน
- ใส่ค่าผิด (เช่น days 0) แสดง error อ่านรู้เรื่อง ไม่ crash

## Step 3 — หน้า Programs (`/programs`)

- `GET /programs` แสดงการ์ดแต่ละโปรแกรม: ชื่อ, `focus_area`/`program_type`, `status`, วันที่
- ปุ่ม **"สร้างโปรแกรมใหม่"** → ไป `/programs/new` (Step 3.5)
- ว่าง: "ยังไม่มีโปรแกรม" + ปุ่มสร้าง

**โปรแกรมทดสอบระหว่างรอคนที่ 1** — สร้างผ่าน Swagger `POST /programs`
(เลือก `exercise_id` จาก `GET /exercises/eligible` ของเครื่องตัวเอง; เลขด้านล่างเป็นตัวอย่าง
ต้องเปลี่ยนเป็น id ที่มีจริงในผลลัพธ์นั้น):
```json
{
  "program_name": "Test Full Body",
  "program_type": "Full Body",
  "exercises": [
    {"exercise_id": 1, "day_order": 1, "exercise_order": 1, "target_sets": 3,
     "rep_min": 8, "rep_max": 12, "target_rpe": 8, "target_rest_seconds": 90},
    {"exercise_id": 2, "day_order": 1, "exercise_order": 2, "target_sets": 3,
     "rep_min": 8, "rep_max": 12, "target_rpe": 8, "target_rest_seconds": 90},
    {"exercise_id": 3, "day_order": 2, "exercise_order": 1, "target_sets": 3,
     "rep_min": 10, "rep_max": 12, "target_weight": 10, "target_rest_seconds": 60}
  ]
}
```

## Step 3.5 — หน้าสร้างโปรแกรม (`/programs/new`)

อ่าน contract ทั้งหมดใน [FRONTEND_SHARED.md ข้อ 7](FRONTEND_SHARED.md) ก่อนเริ่ม
หน้านี้มี 3 ขั้นในหน้าเดียว (ใช้ state ไม่ต้องแยก route):

**ขั้น A — เลือกสไตล์การเล่น**
- โหลด `GET /profile` (404 → "ตั้งค่า profile ก่อน" + ลิงก์ `/onboarding`) เพื่อรู้ `days_per_week`
- แสดงการ์ด 5 ตัวเลือกตามตาราง "สไตล์การเล่น" (ข้อความไทยง่าย ๆ + คำอธิบายใต้ตัวเลือก)
  "ให้ระบบเลือกให้" อยู่บนสุด ติดป้าย "แนะนำ" และถูกเลือกไว้เป็นค่าเริ่มต้น
- ตัวเลือกที่ `days_per_week` ไม่พอ → disabled + บอกเหตุผล
- เลือก **กำหนดเองแต่ละวัน (Freestyle)** → แสดง dropdown ประเภทวัน
  (ทั้งตัว / ส่วนบน / ส่วนล่าง / ดัน / ดึง / ขา) จำนวน `min(days_per_week, 6)` แถว
  ให้ผู้ใช้เลือกทุกวัน (เพิ่ม/ลบวันได้ ระหว่าง 1 ถึง `days_per_week`)
- ปุ่ม "สร้างตาราง" → `POST /programs/generate/preview`
  - สไตล์ปกติ: `{"split": "<ค่า>"}` · Freestyle: `{"days": ["lower", "upper", ...]}`

**ขั้น B — ดูและปรับร่าง**
- แสดงร่างจาก `response.program.exercises` จัดกลุ่มตาม `day_order` เหมือน Program View
  ชื่อท่าจาก `GET /exercises`, หัวการ์ดวันใช้ `response.days[i].day_type` → ข้อความไทย
- หัวการ์ดแต่ละวันมี **dropdown เปลี่ยนประเภทวัน** → เมื่อเปลี่ยน ให้สร้าง array `days` ใหม่
  จาก `response.days` (แทนเฉพาะวันที่เปลี่ยน) แล้วเรียก preview ใหม่ด้วย `{"days": [...]}`
  เช่น ร่าง `upper/lower/upper` → ผู้ใช้เปลี่ยนเป็น `lower/upper/lower`
- ปุ่ม **"สุ่มท่าใหม่"** → เรียก preview ใหม่ด้วย `{"days": <days ปัจจุบัน>}`
- ช่องแก้ชื่อโปรแกรม (ค่าเริ่มต้น `response.program.program_name`, ยาวไม่เกิน 100 ตัวอักษร)
- ปุ่ม "ย้อนกลับไปเลือกสไตล์"
- ระหว่างโหลดร่างให้ปุ่มทั้งหมด disabled + loading (กันกดซ้ำ)

**ขั้น C — บันทึก**
- ปุ่ม **"ใช้ตารางนี้"** → `POST /programs` ด้วย `{...response.program, program_name: <ชื่อที่แก้>}`
  (**ห้ามเพิ่ม key อื่น**) → 201 → ไป `/programs/<program_id>`
- 422 จาก preview (เช่น "ไม่มีท่าที่เล่นได้", "ต้องเล่นอย่างน้อย 2 วัน") → แสดง detail ตรง ๆ
  ถ้าเกี่ยวกับอุปกรณ์/profile ให้มีลิงก์ไป `/onboarding`
- 404/405 จาก preview (endpoint ยังไม่เสร็จ) → "ระบบสร้างโปรแกรมยังไม่พร้อม"
  **ระหว่างรอคนที่ 1** ให้พัฒนาขั้น B/C ด้วย mock response ตามตัวอย่างใน FRONTEND_SHARED ข้อ 7
  (เปลี่ยน `exercise_id` เป็น id ที่มีจริงใน `GET /exercises/eligible` ของเครื่องตัวเอง)
  แล้วลบ mock ออกเมื่อ endpoint จริงพร้อม

**ตรวจรับ:**
- profile 3 วัน: "แยกดัน/ดึง/ขา" กดได้, profile 1 วัน: "แยกส่วนบน/ส่วนล่าง" และ "ดัน/ดึง/ขา" กดไม่ได้
- auto → ได้ร่าง → เปลี่ยนวันที่ 1 จากส่วนบนเป็นส่วนล่าง → ท่าในวันนั้นเปลี่ยนเป็นท่าขา/ท้อง
- Freestyle เลือก ขา/ส่วนบน/ขา → ร่างตรงตามที่เลือก
- กดสุ่มท่าใหม่หลายครั้งแล้ว `GET /programs` **ยังไม่มีโปรแกรมเพิ่ม** (ร่างไม่ถูกบันทึก)
- กด "ใช้ตารางนี้" → มีโปรแกรมเพิ่ม 1 อัน และเปิด Program View ได้ถูกต้อง

## Step 4 — หน้า Program View (`/programs/:programId`)

- `GET /programs/{id}` + `GET /exercises` (map ชื่อท่า, `muscle_group`)
- จัดกลุ่มตาม `day_order` → การ์ด "วันที่ 1", "วันที่ 2", ... เรียงตาม `exercise_order`
- ชื่อวัน: แยก `program_type` ด้วย `"/"` (เช่น `"Lower/Upper/Lower"`) → แสดง
  "วันที่ 1 · ส่วนล่าง" ถ้าจำนวนไม่ตรงกับจำนวนวัน แสดงแค่ "วันที่ N"
  (ดูตาราง `day_type` ใน FRONTEND_SHARED ข้อ 7)
- แจ้งเล็ก ๆ ว่า "แก้ตารางที่บันทึกแล้วไม่ได้ — ถ้าต้องการเปลี่ยนให้สร้างโปรแกรมใหม่"
- แต่ละท่าแสดง: ชื่อท่า, กลุ่มกล้ามเนื้อ, `target_sets` × `rep_min`–`rep_max` reps,
  RPE เป้าหมาย, เวลาพัก (วินาที → "1 นาที 30 วินาที"), น้ำหนักเป้าหมาย
  (`null` → "ครั้งแรก — เลือกน้ำหนักเอง", มีค่า → `Number(x)` + " kg")
- แต่ละวันมีปุ่ม **"เริ่มฝึกวันนี้"** → `navigate(`/logger?programId=${id}&day=${day_order}`)`
  (หน้านั้นเป็นของคนที่ 3)
- 404 → "ไม่พบโปรแกรม" + ลิงก์กลับ

**ตรวจรับ:** เปิดโปรแกรมทดสอบเห็นแยกวันถูกต้อง ชื่อท่าถูก น้ำหนัก null ไม่แสดงเป็น 0
กดเริ่มฝึกแล้ว URL ถูกต้อง

## Step 5 — Dashboard (`/`) — ทำหลัง Step 1–4 เสร็จ

- ถ้า `GET /profile` ได้ 404 → การ์ด "เริ่มต้นใช้งาน" ไป `/onboarding`
- สรุป profile สั้น ๆ (ระดับ, เป้าหมาย, วัน/สัปดาห์, นาที/ครั้ง) + ปุ่มแก้ไข
- โปรแกรมปัจจุบัน = โปรแกรมแรกใน `GET /programs` ที่ `status === "ACTIVE"`
  (โปรแกรมใหม่สุด) → แสดงชื่อ + ปุ่มดูตาราง
- การฝึกล่าสุด: `GET /sessions` ตัวแรก (วันที่) + ลิงก์ `/history/<id>` (ถ้ามี)

## Step 6 — ส่งงาน

1. ทดสอบ flow: Dashboard → Onboarding → Programs → เลือกสไตล์ → ปรับร่าง → บันทึก → กดเริ่มฝึก
2. `npm run build` ต้องผ่านไม่มี error
3. เพิ่มบันทึกใน `docs/CHANGELOG.md` (ส่วนบนสุด): หน้าที่ทำ + สิ่งที่ทดสอบจริง
4. PR → ให้คนที่ 1 หรือ 3 review → merge
