# เพิ่มผู้ใช้สำหรับ Login (ทุกคนต้องทำ 1 ครั้งในเครื่องตัวเอง)

> อ่านไฟล์นี้หลัง `git pull` วันที่ 2026-12-10 เป็นต้นไป · เจ้าของ: คนที่ 1

## ทำไมต้องทำ
แอปจะเปลี่ยนจาก "ผู้ใช้ demo คนเดียว" เป็น **login ได้ 2 บัญชี** แต่ละบัญชีมีข้อมูลแยกกัน
(profile, อุปกรณ์, โปรแกรม, ประวัติการเล่น) บัญชีต้องมีอยู่ในตาราง `users` ของ **MySQL ในเครื่องของแต่ละคน**
เพราะทุกคนใช้ database ของตัวเอง

| username | ชื่อที่แสดง |
| --- | --- |
| `ajgas` | Ajgas |
| `ping` | Ping |

รหัสผ่าน: **ถามคนที่ 1 ในกลุ่ม** (ไม่เขียนไว้ใน repo) · ใน database เก็บแค่ hash ไม่มีรหัสจริง

## ขั้นตอน (ครั้งเดียว)
1. `git pull`
2. เปิด MySQL ให้ทำงาน และมีไฟล์ `backend/.env` ตาม [TEAM_SETUP.md](../TEAM_SETUP.md) อยู่แล้ว
3. ที่โฟลเดอร์โปรเจกต์ (`workout_planner`) รัน:
   ```powershell
   .\.venv\Scripts\python.exe -m backend.seed_users
   ```
4. ต้องเห็น 2 บรรทัดแบบนี้ (เลข `user_id` ในเครื่องแต่ละคนอาจไม่เหมือนกัน ไม่เป็นไร):
   ```
   OK user_id=2 username=ajgas
   OK user_id=3 username=ping
   ```

## สคริปต์นี้ทำอะไรกับ database
- **INSERT 2 แถว ลงตาราง `users` เท่านั้น** (username เก็บในคอลัมน์ `email`, รหัสผ่านเก็บเป็น hash ใน `password_hash`)
- **ไม่ลบ ไม่ DROP ไม่แก้ตารางอื่น** ข้อมูลเดิมทั้งหมดอยู่ครบ
- ทั้ง 2 แถวอยู่ใน transaction เดียว: สำเร็จทั้งคู่ หรือไม่เขียนอะไรเลย
- รันซ้ำได้ ไม่เกิดแถวซ้ำ (ถ้ามี username นั้นแล้ว จะแค่อัปเดต hash)
- ผู้ใช้เดิม `demo@gmail.com` ยังอยู่ แต่ login เข้าไม่ได้ (ไม่มีรหัสผ่าน)

## ถ้ามีปัญหา
| ข้อความ | แก้ |
| --- | --- |
| `Missing database configuration: ...` | ยังไม่มี/ไม่ครบ `backend/.env` → ดู TEAM_SETUP.md |
| `Can't connect to MySQL server` | MySQL ยังไม่เปิด |
| `No module named backend` | ไม่ได้รันจากโฟลเดอร์ `workout_planner` |
| `Table ... users doesn't exist` | ยังไม่เคยสร้าง database → ดู TEAM_SETUP.md (**อย่ารัน baseline SQL ซ้ำถ้ามีข้อมูลอยู่แล้ว** เพราะมันขึ้นต้นด้วย `DROP DATABASE`) |

## ใช้งานหลังเพิ่มผู้ใช้ (backend รองรับแล้ว 2026-12-10)
- ทุก API ยกเว้น `/health` และ `/auth/login` ต้องแนบ token ไม่งั้นได้ **401**
- **Swagger** (`/docs`): `POST /auth/login` ด้วย username/password → copy `token` →
  กดปุ่ม **Authorize** มุมขวาบน → วาง token → ใช้ endpoint อื่นได้ตามปกติ
- login ครั้งแรก `GET /profile` จะได้ **404** (ยังไม่มี profile) → แอปพาไปหน้าเลือกเงื่อนไข
  ข้อมูลของ `ajgas` กับ `ping` แยกกันทั้งหมด
- รายละเอียดสำหรับ frontend (หน้า Login, แนบ token, redirect): `FRONTEND_SHARED.md` ข้อ 5.0
- (ไม่บังคับ) ใส่ `AUTH_SECRET=<ข้อความสุ่มยาว ๆ>` ใน `backend/.env` แล้ว login จะไม่หลุดเมื่อ restart backend
  ถ้าไม่ใส่ ทุกครั้งที่ backend restart (รวม `--reload` ตอนแก้โค้ด) ต้อง login ใหม่
