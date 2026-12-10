# โครงสไลด์ — Smart Workout Planner

ใช้คู่กับ [DEMO_SCRIPT.md](DEMO_SCRIPT.md) · แต่ละสไลด์: **หัวข้อ** / สิ่งที่อยู่บนสไลด์ / สิ่งที่ต้องพูด
ตัวเลขทุกตัวในสไลด์มาจากระบบจริงหรือเอกสารใน repo — อย่าใส่ตัวเลขสมมติ

---

## 1. Smart Workout Planner
- บนสไลด์: ชื่อโปรเจกต์, โลโก้ WRKT/, ชื่อสมาชิก 3 คนและหน้าที่
- พูด: "ระบบวางแผนและบันทึกการออกกำลังกายสำหรับมือใหม่ ที่จัดตารางตามอุปกรณ์ที่มีจริง"

## 2. ปัญหา
- บนสไลด์: 3 ข้อ — ไม่รู้จะเล่นอะไร / มีอุปกรณ์จำกัด (ที่บ้าน) / จดผลไม่ต่อเนื่องจึงไม่รู้ว่าพัฒนาไหม
- พูด: เล่าเป็นตัวอย่างคนหนึ่งที่มีแค่ดัมเบลกับเวลา 3 วัน/สัปดาห์

## 3. Solution
- บนสไลด์: flow 4 ขั้น — ตั้งค่า (ระดับ/เป้าหมาย/เวลา/อุปกรณ์) → สร้างตาราง → บันทึกการฝึก → ดูประวัติ
- พูด: ระบบเลือกท่าจากคลัง 301 ท่าที่อุปกรณ์รองรับ แล้วให้บันทึกผลจริงทุก set

## 4. Architecture
- บนสไลด์: แผนภาพ `React + Vite + Tailwind` → (proxy `/api`) → `FastAPI` → `MySQL 8`
  · 11 ตาราง · 301 ท่า · 22 อุปกรณ์ · ผู้ใช้เดียว (demo user, ยังไม่มี login)
- พูด: frontend ไม่เชื่อม DB ตรง ทุกอย่างผ่าน REST API; backend ตรวจข้อมูลทุก request

## 5. Database — ภาพรวม 11 ตาราง
- บนสไลด์: ER ย่อ จัดกลุ่ม
  - ผู้ใช้: `users`, `user_profiles`, `body_measurements`
  - อุปกรณ์/ท่า: `equipment`, `user_equipment`, `exercises`, `user_exercise_preferences`
  - แผน: `programs`, `program_exercises`
  - **ผลการฝึก: `workout_sessions`, `set_logs`** (ไฮไลต์ — ส่วนที่จะโชว์ต่อ)
- พูด (คนที่ 1): แยก "แผน" (program_exercises = เป้าหมาย) ออกจาก "ผลจริง" (set_logs)

## 6. Onboarding + Program Generator (คนที่ 1–2)
- บนสไลด์: กฎ generator ตาม FRONTEND_SHARED ข้อ 7 (split ตามจำนวนวัน, กรองตามอุปกรณ์, จำนวนท่าตามเวลา,
  sets/reps ตามเป้าหมาย) — ร่างไม่ถูกบันทึกจนกด "ใช้ตารางนี้"
- พูด: ให้คนที่ 1 ยืนยันรายละเอียดกฎก่อน

## 7. LIVE DEMO
- บนสไลด์: คำว่า DEMO ตัวใหญ่ + ลำดับ: Onboarding → สร้างโปรแกรม → START → บันทึก set → ประวัติ
- พูด: สลับไปเบราว์เซอร์ ตาม DEMO_SCRIPT

## 8. ผลการฝึกใน Database: `workout_sessions` + `set_logs` (คนที่ 3)
- บนสไลด์: 2 ตารางและความสัมพันธ์
  ```
  workout_sessions (1) ──< set_logs (N)
  session_id PK            set_log_id PK
  user_id FK → users       session_id FK → workout_sessions  ON DELETE CASCADE
  program_id FK NULL       program_exercise_id FK NULL → program_exercises  ON DELETE SET NULL
    → programs SET NULL    exercise_id FK → exercises
  session_date DATE        set_number INT (>0)
  start_time DATETIME NULL actual_weight DECIMAL(5,2) NULL (kg)
  end_time DATETIME NULL   actual_reps INT (≥0)
  CHECK end ≥ start        rpe DECIMAL(3,1) NULL (1–10) · rir INT NULL (≥0)
                           actual_rest_seconds INT NULL · completed BOOLEAN default TRUE
  ```
- พูด:
  - หนึ่งครั้งที่ฝึก = 1 แถว session, หนึ่ง set = 1 แถว set_logs
  - `program_id` / `program_exercise_id` เป็น NULL ได้ → รองรับฝึกนอกโปรแกรม และถ้าลบโปรแกรม ประวัติยังอยู่ (SET NULL)
  - ลบ session → set ถูกลบตาม (CASCADE)
  - `actual_weight` NULL = ท่าน้ำหนักตัว ไม่ใช่ 0 kg; เก็บ DECIMAL เพื่อความแม่น (เช่น 12.5 kg)
  - ตัวอย่างจริง: ข้อมูลจำลอง 5 session = 75 แถวใน set_logs

## 9. Session API (FastAPI) — 8 route (คนที่ 3 ใช้ทั้งหมด)
- บนสไลด์: ตาราง
  | Method | Path | ใช้ตอน |
  | --- | --- | --- |
  | POST | `/sessions` | กด START (หรือบันทึกย้อนหลังทั้งก้อนพร้อม sets) → 201 |
  | GET | `/sessions` | หน้า History (เรียงวันที่ใหม่สุดก่อน) |
  | GET | `/sessions/{id}` | หน้า Logger/รายละเอียด (header + sets) |
  | POST | `/sessions/{id}/sets` | บันทึก set → 201 |
  | PATCH | `/sessions/{id}` | จบการฝึก (`end_time`) |
  | PATCH | `/sessions/{id}/sets/{set_log_id}` | แก้ set (ส่งเฉพาะช่องที่เปลี่ยน) |
  | DELETE | `/sessions/{id}/sets/{set_log_id}` | ลบ set → 204 |
  | DELETE | `/sessions/{id}?confirm=true` | ลบทั้ง session → 204 (ต้องยืนยัน) |
- พูด: เขียน set ทีละ set ระหว่างฝึก หรือส่งทั้งก้อนย้อนหลังก็ได้ ใช้ตารางเดียวกัน

## 10. Backend ปกป้องข้อมูลอย่างไร (คนที่ 3)
- บนสไลด์: 5 ข้อ พร้อมตัวอย่างที่เจอจริงตอนทดสอบ
  1. **ตัวเลขต้องเป็น number** — ส่ง `"12.5"` (string) → 422
  2. **เวลาเป็นเวลาไทยไม่มี timezone** `YYYY-MM-DDTHH:MM:SS`, `start_time` ต้องวันเดียวกับ `session_date`
  3. **set ซ้ำ → 409** — ท่าเดียวกันห้าม `set_number` ซ้ำใน session; หน้าเว็บใช้เลข = ค่าสูงสุด + 1
     (ไม่ใช่จำนวน set + 1 ซึ่งจะชนเมื่อเคยลบ set กลาง)
  4. **ความเป็นเจ้าของ** — `program_exercise_id` ต้องอยู่ในโปรแกรมของ session และตรงกับ `exercise_id`
  5. **Transaction** — แต่ละ request เขียนใน transaction เดียว (batch สำเร็จทั้งหมดหรือไม่บันทึกเลย)
     และ lock แถวผู้ใช้ก่อนเขียน กันบันทึกชนกัน
- พูด: backend ของคนที่ 1 ผ่าน 51 isolated tests และ 18 MySQL checks (Task 2.5);
  ฝั่งหน้าเว็บทดสอบ Mini E2E กับ backend จริง (ดู CHANGELOG 2026-12-10)

## 11. แผนต่อไป
- บนสไลด์: AI generation (Gemini) · Statistics (1RM / Volume ต่อสัปดาห์) · Auto-regulation ด้วย RPE/RIR
  (เช่นเติม `target_weight` อัตโนมัติจาก set ล่าสุด) · Login/สมัครสมาชิก · Deploy ขึ้น server ·
  Preferences (ท่าโปรด/ท่าที่ไม่เอา)
- พูด: ข้อมูลใน `set_logs` ที่เก็บวันนี้คือวัตถุดิบของ statistics และ auto-regulation

## 12. Q&A / ขอบคุณ
- บนสไลด์: ขอบคุณ + ลิงก์ repo
- เตรียมตอบ: "ทำไม target_weight เป็น NULL?" → มือใหม่ยังไม่รู้น้ำหนักเริ่มต้น ให้เลือกเองครั้งแรก
  · "ข้อมูลประวัติจริงไหม?" → เป็นข้อมูลจำลองที่สร้างผ่าน API (DEMO_DATA.md)
  · "ลบโปรแกรมแล้วประวัติหายไหม?" → ไม่หาย (`program_id` เป็น SET NULL) แต่ตอนนี้ยังไม่มี API ลบโปรแกรม
