> **ยกเลิกแล้ว (2026-12-10):** คนที่ 1 ทำ login จริงแล้ว ใช้ `username` ไม่ใช่ email และไม่มีสมัครสมาชิก ดู [LOGIN_SETUP.md](LOGIN_SETUP.md) และ FRONTEND_SHARED.md §5.0 แทนไฟล์นี้

# ขอ API Login/สมัครสมาชิก — ถึงคนที่ 1 (ข้อเสนอ ยังไม่ตกลง)

วันที่: 2026-12-10 · จาก: คนที่ 3 (frontend รวมคนที่ 2+3)
สถานะ: **ข้อเสนอ** — คนที่ 1 แก้ได้ทุกข้อ ถ้าเปลี่ยนให้แก้ไฟล์นี้และ `frontend/src/api/auth.js`

## ตอนนี้ frontend ทำอะไรอยู่
- ทุกหน้าต้องผ่าน `/login` ก่อน (เก็บสถานะใน `localStorage` key `wrkt.session`)
- หน้า Login เรียก `POST /auth/login` หรือ `POST /auth/register` ด้วย `{email, password}`
- backend ยังไม่มี route นี้ → ได้ 404 → หน้าเว็บขึ้น "ระบบบัญชียังไม่เปิดใช้ (รอ backend)"
  และปุ่ม "เข้าใช้ด้วยบัญชี demo" ซึ่งทุก API ยังใช้ demo user เดิม
- สมัครใหม่ → ไปหน้าตั้งค่าทีละคำถาม (`/setup`) เสมอ · เข้าสู่ระบบ → หน้าหลัก
  (หน้าหลักส่งไป `/setup` ถ้ายังไม่มี profile)

## สัญญาที่เสนอ
| Method | Path | Body | สำเร็จ | ผิดพลาด |
| --- | --- | --- | --- | --- |
| POST | `/auth/register` | `{"email": "...", "password": "..."}` (≥ 6 ตัว) | 201 `{user_id, email, name}` | 409 อีเมลซ้ำ · 422 รูปแบบผิด |
| POST | `/auth/login` | `{"email": "...", "password": "..."}` | 200 `{user_id, email, name}` | 401 อีเมล/รหัสผ่านไม่ถูก |
| POST | `/auth/logout` | — | 204 | — |

เรื่องที่ต้องตัดสินใจ (คนที่ 1):
1. ยืนยันตัวตนต่อ request แบบไหน (cookie session หรือ token ใน header) — frontend ใช้ proxy `/api`
   origin เดียวกัน cookie จึงใช้ได้โดยไม่ต้องตั้ง CORS
2. ทุก route เดิมต้องเปลี่ยนจาก demo user อัตโนมัติ เป็นผู้ใช้ที่ login อยู่
3. เก็บรหัสผ่านใน `users.password_hash` (มีอยู่แล้ว เป็น NULL ได้) ด้วย hash ที่ปลอดภัย เช่น bcrypt/argon2
4. ตาราง `users` มี `email` (UNIQUE) และ `password_hash` อยู่แล้ว ไม่ต้องแก้ schema — ห้ามรัน baseline SQL

ระหว่างนี้: **ตอน present ต้องบอกผู้ชมว่า login เป็นหน้าจอที่รอ backend และใช้บัญชี demo**
