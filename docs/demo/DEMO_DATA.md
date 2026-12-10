# Demo data — ประวัติการฝึกจำลอง

> **ข้อมูลทั้งหมดในไฟล์นี้เป็นข้อมูลจำลองสำหรับ demo** ไม่ใช่การฝึกจริงของใคร
> สร้างผ่าน Session API ของ backend เท่านั้น (ไม่ได้รันไฟล์ `.sql` ใด ๆ)

ผู้จัดทำ: คนที่ 3 · สร้างเมื่อ 2026-12-10 บนเครื่องของคนที่ 3

## 1. สิ่งที่มีอยู่ในฐานข้อมูลของเครื่องคนที่ 3 ตอนนี้

| ตาราง | ข้อมูล |
| --- | --- |
| `user_profiles` | demo user: Beginner · Build muscle · Home · 3 วัน/สัปดาห์ · 60 นาที (มีอยู่ก่อนแล้ว) |
| `user_equipment` | Bodyweight (1), Dumbbell (2) (มีอยู่ก่อนแล้ว) |
| `programs` | `program_id = 1` "Full/Full/Full 3 วัน/สัปดาห์" สร้างจาก `POST /programs/generate/preview` (`split: auto`) แล้วบันทึกด้วย `POST /programs` |
| `program_exercises` | 15 แถว (3 วัน × 5 ท่า, 3×6–8, RPE 9, พัก 180 วินาที, `target_weight = NULL`) |
| `workout_sessions` | 5 แถว `session_id` 2–6 (ตารางด้านล่าง) |
| `set_logs` | 75 แถว (5 session × 5 ท่า × 3 set) |

`session_id` 1, 7, 8 เคยถูกสร้างระหว่างทดสอบ E2E และ**ลบไปแล้ว**ผ่าน
`DELETE /sessions/{id}?confirm=true` (เลข id จึงข้าม — เป็นเรื่องปกติของ AUTO_INCREMENT)

### Session จำลอง

| session_id | session_date | วันของโปรแกรม | เวลา | น้ำหนัก (ดัมเบลต่อข้าง) |
| --- | --- | --- | --- | --- |
| 2 | 2026-11-30 (จ.) | วันที่ 1 | 18:05–18:58 | รอบ 1 |
| 3 | 2026-12-02 (พ.) | วันที่ 2 | 18:10–19:02 | รอบ 1 |
| 4 | 2026-12-04 (ศ.) | วันที่ 3 | 07:30–08:21 | รอบ 1 |
| 5 | 2026-12-07 (จ.) | วันที่ 1 | 18:00–18:55 | รอบ 2 (+2 kg) |
| 6 | 2026-12-09 (พ.) | วันที่ 2 | 18:15–19:06 | รอบ 2 (+2 kg) |

กฎที่ใช้สร้าง set (ดู `seed_demo_sessions.mjs`):
- น้ำหนักรอบ 1 ตามกลุ่มกล้ามเนื้อ: ขา 12 kg, อก 10, หลัง 12, ไหล่ 8, อื่น ๆ 6 → รอบ 2 บวก 2 kg
  (เช่น Sumo Squat 12 → 14 kg, Dumbbell Incline Bench Press 10 → 12 kg) เพื่อให้เห็น progression
- ท่า Bodyweight (Sit-up, Single-Leg Hip Thrust, Skater Squat ฯลฯ) **ไม่ใส่น้ำหนัก** → `actual_weight = NULL`
- reps รอบ 1 = 8/7/6, รอบ 2 = 8/8/7 · RPE 7.5/8/9 (รอบ 2: 7.5/8/8.5) · RIR 3/2/1
- พัก 180 วินาทีหลัง set 1 และ 2 (set สุดท้ายไม่มีเวลาพัก)

ผลบนหน้าจอ: History มี 5 รายการ, Dashboard สัปดาห์นี้ (7–13 ธ.ค.) นับได้ 2 ครั้ง
→ แถบเป้าหมาย 2/3 และ "วันถัดไป" ของโปรแกรม 1 = วันที่ 3 (ถ้ายังไม่ได้สร้างโปรแกรมใหม่)

## 2. สร้างซ้ำบนเครื่องที่จะใช้ demo

**ฐานข้อมูลแต่ละเครื่องไม่ sync กันผ่าน git** ต้องทำบนเครื่องที่จะเปิดตอน present
(ทีมต้องตกลงกันว่าจะ demo จากเครื่องไหน)

1. รัน backend จาก root ของ repo แล้วเช็กว่า `GET http://127.0.0.1:8000/health/db` ได้ `connected`
2. ต้องมี profile และอุปกรณ์ (Bodyweight + Dumbbell) แล้ว — ทำผ่านหน้า `/onboarding`
3. ต้องมีโปรแกรมที่ generate จริง 1 โปรแกรม — ทำผ่านหน้า `/programs/new` → "ให้ระบบเลือกให้" →
   "ใช้ตารางนี้" แล้วจด `program_id` จาก URL `/programs/<id>`
4. รันสคริปต์จาก root ของ repo (ต้องมี Node.js 22+ ไม่ต้องติดตั้ง package เพิ่ม):
   ```
   node docs/demo/seed_demo_sessions.mjs <program_id>
   ```
   สคริปต์เรียก `GET /programs/{id}`, `GET /exercises`, `GET /sessions` แล้ว `POST /sessions`
   5 ครั้ง (ส่ง header + sets ทั้งก้อนในครั้งเดียว — batch แบบ all-or-nothing)
   ถ้าโปรแกรมนั้นมี session วันที่เดียวกันอยู่แล้วสคริปต์จะหยุด ไม่สร้างซ้ำ
5. เปิด `/history` ต้องเห็น 5 รายการ

> ถ้ารันหลังวันที่ 13 ธ.ค. 2026 วันที่ในสคริปต์จะไม่อยู่ใน "สัปดาห์นี้" แล้ว
> ให้แก้ `SCHEDULE` ในสคริปต์ให้เป็นวันที่ย้อนหลังจากวัน demo

## 3. ลบข้อมูลจำลอง

**ห้ามรัน baseline SQL เพื่อล้างข้อมูล** (ขึ้นต้นด้วย `DROP DATABASE`)
ลบทีละ session ผ่านหน้าเว็บ: `/history/<id>` → "ลบ session นี้" → "ลบถาวร"
หรือ Swagger `DELETE /sessions/{id}?confirm=true` — set ของ session นั้นถูกลบตาม (`ON DELETE CASCADE`)
โปรแกรมไม่มี API ลบ จึงคงอยู่ (ไม่กระทบ demo)

## 4. ตรวจใน MySQL (ถ้าต้องการโชว์ตอน present)

```sql
SELECT * FROM workout_sessions ORDER BY session_id DESC LIMIT 5;
SELECT session_id, COUNT(*) AS sets, SUM(actual_weight * actual_reps) AS volume
FROM set_logs GROUP BY session_id ORDER BY session_id;
SELECT * FROM set_logs WHERE session_id = 6 AND actual_weight IS NULL;  -- ท่า bodyweight
```
คำสั่งข้างบนเป็น SELECT อ่านอย่างเดียว คนที่ 3 ยังไม่ได้รันเอง (ไม่ได้ใช้รหัส MySQL ของเครื่อง)
ข้อมูลตรวจผ่าน `GET /sessions` และ `GET /sessions/{id}` ซึ่งอ่านจาก MySQL ตัวเดียวกัน
