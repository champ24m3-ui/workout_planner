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
| คนที่ 1 | Backend + Program Generator (`POST /programs/generate/preview`) | `backend/` |
| คนที่ 2 | Setup frontend, Onboarding (Profile + Equipment), Program View, Dashboard | `frontend/` (ไฟล์ตามข้อ 4) |
| คนที่ 3 | Workout Logger, History, ข้อมูลและสคริปต์ Demo, สไลด์ | `frontend/` (ไฟล์ตามข้อ 4), `docs/demo/` |

**Flow ที่จะโชว์ใน demo:**
Onboarding (Beginner, เลือกอุปกรณ์) → เลือกสไตล์การเล่น → ดู/ปรับร่าง → บันทึก → ดูตารางแต่ละวัน →
กด "เริ่มฝึกวันนี้" → บันทึก set (น้ำหนัก/reps/RPE/RIR/พัก) → จบการฝึก → ดูประวัติ

**ไม่ทำใน demo** (ใส่ในสไลด์ "แผนต่อไป"): AI generation, Statistics (1RM/Volume),
Auto-regulation, สมัครสมาชิก (มีแค่ login 2 บัญชีที่กำหนดไว้), deploy ขึ้น server
(Preferences favorite/excluded มี API แล้ว 2026-12-10 ดูข้อ 5 "Preferences")

## 2. กฎสำคัญ (ห้ามละเมิด)

1. **ห้ามแก้ไฟล์ใน `backend/`, `database/`, ไฟล์ `.sql`** — ของคนที่ 1 ถ้าต้องการ
   API เพิ่มหรือเจอบั๊ก backend ให้แจ้งคนที่ 1
2. **ห้ามรัน `database/Project_add_Equipment.sql` กับฐานข้อมูลที่มีข้อมูลอยู่แล้ว**
   ไฟล์นี้ขึ้นต้นด้วย `DROP DATABASE` (ดู [TEAM_SETUP.md](../TEAM_SETUP.md))
3. **ห้าม commit** `backend/.env`, `node_modules/`, `frontend/dist/`
4. แก้เฉพาะไฟล์ที่เป็นของตัวเองตามข้อ 4 เพื่อไม่ให้ git conflict
5. **มี login แล้ว (2026-12-10):** 2 บัญชี `ajgas` และ `ping` ไม่มีหน้าสมัครสมาชิก ดูข้อ 5.0 และ
   [LOGIN_SETUP.md](LOGIN_SETUP.md) (ทุกคนต้องรัน `python -m backend.seed_users` 1 ครั้ง)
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
    pages/Onboarding.jsx, Programs.jsx, NewProgram.jsx,
         ProgramView.jsx, Dashboard.jsx        # คนที่ 2
    pages/Logger.jsx, History.jsx,
         SessionDetail.jsx                     # คนที่ 3
```

**Routes** (2026-12-10: ผู้ใช้ให้รวมงานคนที่ 2 และ 3 เป็นชุดเดียว ต้อง login ก่อนทุกหน้า):

| Path | หน้า | เจ้าของ |
| --- | --- | --- |
| `/login` | เข้าสู่ระบบ / สมัคร (รอ API — ดู [AUTH_REQUEST.md](AUTH_REQUEST.md)) | รวม |
| `/setup` | ตั้งค่าทีละคำถาม → สร้างร่าง → บันทึกโปรแกรม (เต็มจอ) | รวม |
| `/` | Dashboard (ไม่มี profile → ส่งไป `/setup`) | รวม |
| `/settings` | ข้อมูลของฉัน, บันทึกน้ำหนัก, ตั้งค่าใหม่, ออกจากระบบ (`/onboarding` redirect มาที่นี่) | รวม |
| `/settings/exercises` | ท่าที่ชอบ / ไม่เอา (Preferences) เข้าจากแถวในหน้าตั้งค่า | รวม |
| `/programs` | รายการโปรแกรม | รวม |
| `/programs/new` | ขั้นของโปรแกรมใน wizard (เน้นส่วน/สไตล์/ยืด/สถิติ) → ร่าง → บันทึก (เต็มจอ) | รวม |
| `/programs/:programId` | ตารางฝึกแต่ละวัน | รวม |
| `/logger?programId=<id>&day=<day_order>[&sessionId=<id>]` | ระหว่างฝึก (เต็มจอ) เปิดแล้วสร้าง session ทันที | รวม |
| `/history` | รายการ session | รวม |
| `/history/:sessionId` | รายละเอียด session / แก้ไข / ลบ | รวม |

**Proxy:** frontend เรียก API ด้วย prefix `/api` เสมอ เช่น `fetch("/api/profile")`
Vite จะ proxy ไปที่ `http://127.0.0.1:8000/profile` (ตัด `/api` ออก) จึงไม่ต้องตั้ง CORS
และ path ของหน้าเว็บ (`/programs`) ไม่ชนกับ path ของ API

### 4.1 ธีมและหน้าตา (ตกลงแล้ว 2026-12-09 — agent ต้องทำตาม)

ทั้งเว็บใช้ธีมมืดแบบ "สปอร์ต v2" สีและฟอนต์กำหนดไว้ที่เดียวใน `src/index.css`
(Tailwind v4 `@theme`) ทุกหน้าต้องใช้ชื่อสีจากธีม เพื่อให้แก้ที่เดียวแล้วทุกหน้าเปลี่ยนตาม

**หลัง `git pull` ให้รัน `npm install` ใน `frontend/` อีกครั้ง** (เพิ่มแพ็กเกจไอคอน `lucide-react`)

**สี — ใช้ชื่อเหล่านี้เท่านั้น** ห้ามใช้สี Tailwind ตรง ๆ เช่น `slate-*`, `gray-*`,
`indigo-*`, `bg-white`, `text-black`, `red-*` หรือค่า hex ใน className

| ใช้ทำอะไร | class |
| --- | --- |
| พื้นหลังหน้า | `bg-ink` (body ตั้งไว้แล้ว ไม่ต้องใส่ซ้ำ) |
| กล่อง / การ์ด / ช่องกรอก | `bg-surface`; hover หรือปุ่มรอง `bg-surface-2` |
| เส้นขอบ / เส้นคั่น | `border-line`; ขอบช่องกรอก `border-line-strong` |
| ตัวหนังสือ | หลัก `text-fg`, รอง `text-muted`, เล็ก/ลำดับ `text-subtle` |
| ปุ่มหลัก / สิ่งที่เลือก / "วันนี้" | `bg-brand text-on-brand`, hover `hover:bg-brand-hover`; ข้อความเน้น `text-brand` |
| เสร็จแล้ว (เช่น เซ็ตที่ทำครบ) | `bg-done` หรือ `text-done` (สีขาว แยกจากสีปุ่ม) |
| ผิดพลาด | `text-danger`, พื้น `bg-danger-bg`, ขอบ `border-danger` |
| เตือน | `text-warn` |
| focus ของปุ่ม/ลิงก์ | `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink` |

**ตัวอักษรและรูปทรง**
- หัวข้อหน้าและตัวเลขใหญ่ (เช่น น้ำหนัก, sets×reps) ใช้ `font-display` (Anton)
  Anton มีน้ำหนักเดียว: **ห้ามใส่ `font-bold`/`font-extrabold`/`italic` คู่กับ `font-display`**
  ข้อความไทยทั่วไปใช้ฟอนต์ปกติ (Kanit) ไม่ต้องใส่ class
- หัวข้อหน้าเป็นภาษาอังกฤษตัวใหญ่ + ชื่อไทยใต้ เช่น
  `<h1><span className="block font-display text-6xl leading-[0.9]">HISTORY</span><span className="mt-1 block text-lg font-bold">ประวัติการฝึก</span></h1>`
- มุมใช้ `rounded-sm` (เหลี่ยม) ไม่ใช้ `rounded-xl`/`rounded-2xl`, ไม่ใส่ `shadow`
- ไม่ใช้กล่องสีรองไอคอน (icon tile) — ใส่ไอคอนเปล่า ๆ ได้
- ไอคอนใช้ `lucide-react` เท่านั้น (ห้ามใช้ emoji เป็นไอคอน) ใส่ `aria-hidden="true"` เมื่อมีข้อความกำกับอยู่แล้ว
- ปุ่มเริ่มฝึกเขียนแค่ `START` (ดูตัวอย่าง `StartLink` ใน `pages/Dashboard.jsx`)
- อย่าแสดงตัวเลขที่ไม่มีข้อมูลจริง (เช่น streak, PR) เป็นตัวเลขสมมติ
- ถ้าใช้สีบอกสถานะ ต้องมีข้อความหรือตัวเลขกำกับด้วย ไม่ใช้สีอย่างเดียว

**Layout ที่ `App.jsx` จัดให้แล้ว**
- แถบบนมีแค่โลโก้ `WRKT/`; **เมนูหลักอยู่ด้านล่างจอ** (`fixed bottom-0`) ทุกขนาดจอ
- `<main>` มี `max-w-3xl px-4 pt-6 pb-28` อยู่แล้ว หน้าไม่ต้องใส่ความกว้าง/padding รอบนอกซ้ำ
- ถ้าหน้าไหนต้องมีปุ่มติดด้านล่าง (เช่นปุ่มบันทึกใน Logger) ให้ใช้ `sticky bottom-20`
  หรือวางไว้ท้ายเนื้อหา **ห้ามใช้ `fixed bottom-0` ทับเมนู**

**ของกลางที่ใช้ได้ (ของคนที่ 2 — ใช้ได้ แต่ถ้าจะแก้ให้บอกก่อน)**
- `lib/labels.js` — ชื่อไทยของกล้ามเนื้อ/จุดเน้น/ระดับ/สถานที่: `muscleLabel()`, `focusLabel()`, `LEVEL_LABELS`, `LOCATION_LABELS`
- `lib/format.js` — `localDate()`, `localDateTime()`, `toNumber()`, `formatRest()`, `formatDate()`
- `lib/dayTypes.js` — `dayTypeLabel()`, `programDayLabels()` (ชื่อวันของโปรแกรม)
- `components/ProgramStatusBadge.jsx`

**ห้ามแก้ `src/index.css` หรือแถบบน/เมนูล่างใน `App.jsx` โดยไม่บอกคนที่ 2**
(การเพิ่ม `<Route>` ของตัวเองใน `App.jsx` ทำได้ตามปกติ)

## 5. API cheat sheet (backend ที่มีอยู่แล้ว)

รายละเอียดเต็มดูที่ Swagger `/docs` หรือ [BACKEND_SPEC.md](../BACKEND_SPEC.md)
**ทุก route (ยกเว้น `/health`, `/auth/login`) ต้องแนบ token** — backend รู้ว่าเป็นใครจาก token เอง ไม่ต้องส่ง user_id

### 5.0 Login (ใหม่ 2026-12-10)
| Method | Path | Body / หมายเหตุ |
| --- | --- | --- |
| POST | `/auth/login` | `{"username": "ping", "password": "..."}` → 200 `{token, user_id, username, name}` · ผิด → 401 `"Invalid username or password."` |
| GET | `/auth/me` | ใครกำลัง login อยู่ `{user_id, username, name}` (ใช้ตอนเปิดแอปเพื่อเช็กว่า token ยังใช้ได้) |

สิ่งที่ frontend ต้องทำ (คนที่ 2):
1. **หน้า `/login`**: ช่อง username + password + ปุ่มเข้าสู่ระบบ แสดง error เมื่อได้ 401 · ไม่มีปุ่มสมัคร
2. เก็บ `token` (และ `name`) ใน `localStorage` หลัง login สำเร็จ
3. **`client.js` ที่เดียว**: ทุก request ใส่ header `Authorization: Bearer <token>`
4. ได้ **401** จาก route ไหนก็ตาม (ยกเว้นหน้า login เอง) → ลบ token แล้วไป `/login`
   (token หมดอายุใน 12 ชม. และใช้ไม่ได้ถ้า backend restart โดยไม่ได้ตั้ง `AUTH_SECRET`)
5. **หลัง login**: เรียก `GET /profile` → **404 = ผู้ใช้ใหม่ → พาไป `/onboarding` อัตโนมัติ** · 200 → Dashboard
6. ปุ่ม **ออกจากระบบ** (เช่นในแถบบน): ลบ token → `/login` (ไม่ต้องเรียก API)
7. ทุกหน้าที่ไม่ใช่ `/login` ต้อง login ก่อน (ไม่มี token → `/login`)
8. แสดงชื่อผู้ใช้ (`name`) มุมบนได้ เพื่อให้เห็นชัดตอน demo ว่าสลับบัญชีแล้วข้อมูลแยกกัน

ใน Swagger `/docs`: เรียก `POST /auth/login` → copy `token` → กดปุ่ม **Authorize** (มุมขวาบน) → วาง token → ยิง route อื่นได้

### Profile
| Method | Path | Body / หมายเหตุ |
| --- | --- | --- |
| GET | `/profile` | 404 ถ้ายังไม่มี profile |
| PATCH | `/profile` | ส่งเฉพาะ field ที่แก้ ถ้ายังไม่มี profile ต้องส่งครบ 5 field |

Field และค่าที่รับ (ต้องสะกดตรงทุกตัวอักษร):
- `fitness_level`: `"Beginner"` · `"Novice"` · `"Intermediate"` · `"Advanced"` · `"Expert"`
- `primary_goal`: `"Build muscle"` · `"Lose fat"` · `"General fitness"` · `"Maintain weight"` · `"Lose fat and build muscle"`
- `workout_location`: `"Home"` · `"Gym"`
- `days_per_week`: integer 1–7
- `minutes_per_session`: integer > 0

**เพิ่ม 2026-12-10 (ไม่บังคับ ส่งพร้อม 5 field ตอนสร้าง หรือส่งทีหลังก็ได้):**
- `name`: ชื่อเล่น string 1–100 ตัวอักษร (เก็บใน `users.name`)
- `gender`: `"Male"` · `"Female"`
- `birth_date`: `"YYYY-MM-DD"` เช่น หน้าเลือกปีเกิดส่ง `"2006-01-01"`
- `height_cm`: **JSON number** 50–250 เช่น `170` หรือ `170.5` (ถ้าผู้ใช้เลือก ft ให้แปลงเป็น cm ก่อนส่ง)
- response ของ GET/PATCH มี 4 field นี้เพิ่ม — `height_cm` กลับมาเป็น **string** เช่น `"170.50"`
- 5 field เดิมยังจำเป็นตอนสร้าง profile ครั้งแรก — ส่งแค่ field ใหม่อย่างเดียวตอนยังไม่มี profile → 422

### Body weight (ใหม่ 2026-12-10)
| Method | Path | Body / หมายเหตุ |
| --- | --- | --- |
| POST | `/body-measurements` | `{"weight_kg": 66.6}` (JSON number 20–400, ถ้าเลือก lbs ให้แปลงเป็น kg) → 201 `{measurement_id, measured_at, weight_kg}` |
| GET | `/body-measurements` | ประวัติน้ำหนักทั้งหมด ใหม่สุดก่อน (ใช้ทำกราฟใน Dashboard ได้) |

บันทึกน้ำหนักได้หลายครั้ง ทุกครั้งเป็นแถวใหม่ ไม่ทับของเดิม · `weight_kg` ใน response เป็น string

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

### Preferences — ท่าที่ชอบ / ไม่เอา (ใหม่ 2026-12-10)
| Method | Path | หมายเหตุ |
| --- | --- | --- |
| GET | `/preferences` | `[{exercise_id, exercise_name, muscle_group, equipment_id, preference_type}]` ท่าที่ไม่ได้ตั้งค่า = ไม่อยู่ในรายการ |
| PUT | `/preferences/{exercise_id}` | `{"preference_type": "favorite"}` หรือ `"excluded"` → 200 แถวนั้น · ตั้งซ้ำ = สลับค่า · ท่าที่มองไม่เห็น → 404 · ค่าอื่น → 422 |
| DELETE | `/preferences/{exercise_id}` | กลับเป็นปกติ → 204 (ไม่มีอยู่แล้วก็ 204) |

ผลกับ generator: `excluded` ไม่ถูกเลือกเลย · `favorite` ถูกเลือกก่อนท่าอื่นในกลุ่มกล้ามเดียวกัน
(ยังสลับท่าให้หลากหลายข้ามวันเหมือนเดิม) · มีผลกับร่างที่สร้าง**ครั้งต่อไป** ไม่แก้โปรแกรมที่บันทึกแล้ว

### Programs
| Method | Path | หมายเหตุ |
| --- | --- | --- |
| GET | `/programs` | รายการ header เรียงใหม่สุดก่อน |
| GET | `/programs/{id}` | header + `exercises[]` เรียงตาม `day_order`, `exercise_order` |
| POST | `/programs` | บันทึกโปรแกรม (ใช้บันทึกร่างจาก generator และสร้างโปรแกรมทดสอบ) |
| POST | `/programs/generate/preview` | สร้างร่างโปรแกรม **ไม่บันทึก** ดูข้อ 7 |
| DELETE | `/programs/{id}?confirm=true` | **ลบทั้งโปรแกรม** → 204 · ไม่ใส่ `confirm=true` → 422 · ไม่ใช่ของเรา/ไม่มี → 404 (ใหม่ 2026-12-10) |
| POST | `/programs/{id}/exercises` | **เพิ่มท่า** ต่อท้ายวันนั้น → 201 ProgramDetail ทั้งก้อน (ใหม่) |
| DELETE | `/programs/{id}/exercises/{program_exercise_id}` | **ลบท่า** → 200 ProgramDetail ทั้งก้อน (ใหม่) |
| GET | `/programs/{id}/suggestions` | **แนะนำน้ำหนัก** จากครั้งก่อน ดูข้อ 7 "แนะนำน้ำหนัก" (ใหม่ 2026-12-10) |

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

0. **401 = ยังไม่ได้ login หรือ token ใช้ไม่ได้แล้ว** → ไปหน้า `/login` (ดูข้อ 5.0) ไม่ใช่บั๊ก backend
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
   (ใหม่ 2026-12-10) ระดับมือใหม่/เริ่มคล่อง generator ใส่น้ำหนักเริ่มต้นให้แล้วจากน้ำหนักตัว ส่วนสูง เพศ อายุ
   ท่าท้อง/bodyweight/บาร์ที่เบากว่าแกนเปล่า ยังเป็น `null` · Dumbbell/Kettlebell = น้ำหนัก**ต่อข้าง**
4. **set_number ซ้ำ = 409:** ท่าเดียวกันในโปรแกรม (`program_exercise_id` เดียวกัน)
   ห้ามมี `set_number` ซ้ำใน session เดียว เลข set ถัดไป = `set_number` สูงสุดที่มีอยู่ + 1 (**ห้ามใช้จำนวน set + 1** เพราะถ้าเคยลบ set กลาง ๆ จะได้เลขซ้ำ → 409)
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

## 7. Program Generator — สร้าง "ร่าง" ก่อนบันทึก (ตกลงแล้ว 2026-12-07, คนที่ 1 กำลังทำ)

### Flow
```
เลือกสไตล์การเล่น → ระบบสร้าง "ร่าง" (ยังไม่บันทึก) → ผู้ใช้ดู/ปรับประเภทแต่ละวัน/สุ่มใหม่
→ กด "ใช้ตารางนี้" → บันทึกด้วย POST /programs (endpoint เดิม)
```
กด generate กี่ครั้งก็ไม่มีโปรแกรมค้างในฐานข้อมูล บันทึกจริงเฉพาะตอนกด "ใช้ตารางนี้"
**ยังแก้โปรแกรมที่บันทึกแล้วไม่ได้** (backend ไม่มี edit) — ถ้าอยากเปลี่ยนให้สร้างใหม่

### สไตล์การเล่น (ข้อความบนจอใช้ภาษาง่าย ๆ)

| ตัวเลือกบนจอ | คำอธิบาย | `split` | ใช้ได้เมื่อ `days_per_week` |
| --- | --- | --- | --- |
| ⭐ ให้ระบบเลือกให้ (แนะนำ) | ระบบจัดให้ตามจำนวนวันที่เล่นได้ | `auto` | 1–7 |
| เล่นทั้งตัวทุกครั้ง | ทุกครั้งฝึกครบ ขา อก หลัง ไหล่ ท้อง | `full_body` | 1–7 |
| แยกส่วนบน / ส่วนล่าง | วันหนึ่งอก หลัง ไหล่ แขน อีกวันขาและท้อง | `upper_lower` | ≥ 2 |
| แยกวันดัน / ดึง / ขา | ดัน (อก ไหล่ หลังแขน), ดึง (หลัง หน้าแขน), ขา | `push_pull_legs` | ≥ 3 |
| กำหนดเองแต่ละวัน (Freestyle) | เลือกเองว่าวันที่ 1, 2, 3... เล่นอะไร | ส่ง `days` (ดูด้านล่าง) | 1–7 |

ตัวเลือกที่จำนวนวันไม่พอให้ **disabled** พร้อมข้อความ เช่น "ต้องเล่นอย่างน้อย 2 วัน/สัปดาห์"
(backend ตอบ 422 ถ้าส่งมาอยู่ดี) จำนวนวันมาจาก `days_per_week` ใน profile

ระบบจัดวันให้อัตโนมัติแบบนี้ (7 วันจะถูกจัดเป็น 6 วัน มีวันพัก 1 วัน):

| วัน/สัปดาห์ | `auto` | `full_body` | `upper_lower` | `push_pull_legs` |
| --- | --- | --- | --- | --- |
| 1 | Full | Full | ❌ | ❌ |
| 2 | Full ×2 | Full ×2 | Upper/Lower | ❌ |
| 3 | Full ×3 | Full ×3 | Upper/Lower/Upper | Push/Pull/Legs |
| 4 | Upper/Lower/Upper/Lower | Full ×4 | U/L/U/L | Push/Pull/Legs/Push |
| 5 | Push/Pull/Legs/Upper/Lower | Full ×5 | U/L/U/L/U | P/P/L/P/P |
| 6–7 | Push/Pull/Legs ×2 | Full ×6 | U/L ×3 | Push/Pull/Legs ×2 |

### ประเภทวัน (`day_type`) — ใช้ทั้ง Freestyle และการปรับร่าง

| `day_type` | ข้อความบนจอ | กลุ่มกล้ามเนื้อ | ชื่อใน `program_type` |
| --- | --- | --- | --- |
| `full_body` | ทั้งตัว | Legs, Chest, Back, Shoulders, Core | `Full` |
| `upper` | ส่วนบน | Chest, Back, Shoulders, Biceps, Triceps | `Upper` |
| `lower` | ส่วนล่าง | Legs, Core | `Lower` |
| `push` | ดัน | Chest, Shoulders, Triceps | `Push` |
| `pull` | ดึง | Back, Biceps | `Pull` |
| `legs` | ขา | Legs, Core | `Legs` |

### `POST /programs/generate/preview` — สร้างร่าง (ไม่บันทึก)

Request body (ทุก field ไม่บังคับ):
```json
{ "split": "auto", "days": ["lower", "upper", "lower"] }
```
- ไม่ส่งอะไรเลย = `{"split": "auto"}`
- **ถ้าส่ง `days` มา ระบบใช้ตามนั้นเลยและไม่สนใจ `split`** — ใช้ทั้งโหมด Freestyle และตอนผู้ใช้
  เปลี่ยนประเภทวันในร่าง (เช่นได้ Upper/Lower/Upper แล้วเปลี่ยนเป็น Lower/Upper/Lower)
  `days` ต้องมี 1 ถึง `days_per_week` รายการ แต่ละตัวเป็น `day_type` ในตารางด้านบน
- ทุกครั้งที่เรียกอาจได้ท่าต่างจากเดิม → ใช้เป็นปุ่ม "สุ่มท่าใหม่" ได้ (ส่ง `days` เดิมกลับไป)

**คำถามเสริมจากหน้า Onboarding (เพิ่ม 2026-12-10, ไม่บังคับ, preview ไม่บันทึกค่าเหล่านี้)**
ถามในหน้าจอแล้วเก็บไว้ใน state ของ frontend จากนั้นส่งมากับ preview ทุกครั้ง (รวมตอนกด "สุ่มท่าใหม่"):
```json
{ "split": "auto",
  "focus": ["Chest", "Biceps"],
  "stretch": true,
  "records": [{"exercise_id": 1, "weight_kg": 80, "reps": 5}] }
```
| field | ความหมาย | กฎ |
| --- | --- | --- |
| `focus` | ส่วนที่อยากเน้น → วันที่ตรงกับกลุ่มนั้นจะได้ท่าของกลุ่มนั้นเพิ่ม 1 ท่า | สูงสุด 3 ค่า จาก `Chest` `Back` `Shoulders` `Biceps` `Triceps` `Legs` `Core` |
| `stretch` | ปิดท้ายแต่ละวันด้วยท่ายืดเหยียด 1 ท่า (2 set × 1 ครั้ง = ค้างไว้) | ได้ก็ต่อเมื่อผู้ใช้เลือกอุปกรณ์ **Yoga Mat** ไว้ ถ้าไม่มี ระบบจะข้ามไป |
| `records` | สถิติท่าหลัก ("เคยเล่นท่านี้ไหม" → "หนักสุดกี่ kg กี่ครั้ง") → ระบบคำนวณ `target_weight` ตั้งต้น และเลือกท่านั้นก่อน | สูงสุด 10 ท่า, `weight_kg` 0–999, `reps` 1–20, หา `exercise_id` จาก `GET /exercises` ด้วยชื่อท่า |

ตัวอย่าง map ปุ่มในหน้าจอ → `focus`: "แขนใหญ่" → `["Biceps","Triceps"]` · "อกกว้าง" → `["Chest"]` ·
"หลังทรง V" → `["Back"]` · "ไหล่กว้าง" → `["Shoulders"]` · "ช่วงล่าง" → `["Legs"]` · "หน้าท้อง" → `["Core"]`
ถ้ามี `focus` → `program.focus_area` จะเป็น เช่น `"Build muscle +Chest/Biceps"`
ค่าผิด (เช่น `"Arms"`, ส่งเกิน 3 ค่า, `reps` 0) → 422

Response **200**:
```json
{
  "split": "upper_lower",
  "days": [
    {"day_order": 1, "day_type": "upper"},
    {"day_order": 2, "day_type": "lower"},
    {"day_order": 3, "day_type": "upper"}
  ],
  "program": {
    "program_name": "Upper/Lower 3 วัน/สัปดาห์",
    "program_type": "Upper/Lower/Upper",
    "focus_area": "Build muscle",
    "exercises": [
      {"exercise_id": 12, "day_order": 1, "exercise_order": 1, "target_sets": 3,
       "rep_min": 8, "rep_max": 12, "target_weight": null, "target_rpe": 8,
       "target_rest_seconds": 90}
    ]
  }
}
```
- `program` มีรูปแบบ**ตรงกับ body ของ `POST /programs`** — บันทึกโดยส่ง `program` ทั้งก้อน
  (แก้ได้แค่ `program_name`; **ห้ามเพิ่ม key อื่น** เพราะ `POST /programs` ตอบ 422 ถ้ามี key แปลก)
- `split` ใน response = ค่าที่ส่งมา (`auto` ยังเป็น `auto`; ถ้าส่ง `days` มาจะเป็น `custom`) ใช้ `days[].day_type` เพื่อรู้ว่าแต่ละวันเป็นแบบไหน
- ชื่อท่า/กลุ่มกล้ามเนื้อ map จาก `GET /exercises` เหมือนหน้า Program View

Errors: 404 ยังไม่มี profile · 422 profile ไม่ครบ / ไม่มีอุปกรณ์ / ไม่มีท่าที่เล่นได้ /
สไตล์ใช้กับจำนวนวันนี้ไม่ได้ / `days` ผิด (ข้อความใน `detail` อ่านแล้วเข้าใจได้ ให้แสดงตรง ๆ)

### แก้ร่างก่อนบันทึก: ลบ/เพิ่มท่า (แบบ 1 — backend ไม่ต้องเพิ่มอะไร)
ร่างยังไม่อยู่ใน DB เป็นแค่ JSON ใน state ของหน้า → แก้ `program.exercises` ได้เลยก่อนกดบันทึก
1. ปุ่ม 🗑 ข้างท่า → เอา item นั้นออกจาก `program.exercises`
2. ปุ่ม "+ เพิ่มท่า" ในแต่ละวัน → เลือกจาก `GET /exercises/eligible` (ค้นหาตามชื่อ/กลุ่มกล้ามได้) →
   สร้าง item ใหม่ `{exercise_id, day_order: วันนั้น, exercise_order, target_sets, rep_min, rep_max,
   target_weight: null, target_rpe, target_rest_seconds}` โดย**คัดลอก sets/reps/RPE/พัก จากท่าอื่นในวันเดียวกัน**
3. ก่อนบันทึก **เรียง `exercise_order` ใหม่เป็น 1, 2, 3, … ในแต่ละวัน** (ห้ามซ้ำในวันเดียวกัน)
4. แต่ละวันต้องเหลืออย่างน้อย 1 ท่า (ซ่อนปุ่ม 🗑 ถ้าเหลือท่าเดียว)
- ถ้ากด "สุ่มท่าใหม่"/เปลี่ยนประเภทวันหลังแก้ ร่างที่แก้เองจะถูกแทนที่ → ถามยืนยันก่อน
- `POST /programs` ตรวจซ้ำให้: ท่าที่อุปกรณ์ไม่รองรับ / ลำดับซ้ำ → 422 และไม่บันทึกอะไรเลย

### บันทึก
`POST /programs` ด้วย `response.program` → 201 ProgramDetail → ไป `/programs/<program_id>`

### แก้โปรแกรมที่บันทึกแล้ว (แบบ 2 — หน้า Program View, ใหม่ 2026-12-10)
**เพิ่มท่า** `POST /programs/{id}/exercises`:
```json
{"exercise_id": 12, "day_order": 2, "target_sets": 3, "rep_min": 8, "rep_max": 12,
 "target_weight": null, "target_rpe": 8, "target_rest_seconds": 90}
```
- **ไม่ต้องส่ง `exercise_order`** (ส่งมา → 422) backend ต่อท้ายวันนั้นให้เอง
- ตัวเลขทศนิยมส่งเป็น JSON number · `target_weight`/`target_rpe`/`target_rest_seconds` ไม่บังคับ
- ท่าต้องมาจาก `GET /exercises/eligible` ไม่งั้น 422 `"Program contains unavailable exercises."`
- ตอบ 201 พร้อมโปรแกรมทั้งก้อน → เอามาแทน state ได้เลย ไม่ต้อง GET ใหม่

**ลบท่า** `DELETE /programs/{id}/exercises/{program_exercise_id}` → 200 โปรแกรมทั้งก้อน
- ท่าสุดท้ายของโปรแกรมลบไม่ได้ → **409** (ให้ลบทั้งโปรแกรมแทน) · ไม่มีท่านี้ในโปรแกรม → 404
- ถามยืนยันก่อนลบ · **ประวัติไม่หาย**: set ที่เคยบันทึกของท่านั้นยังอยู่ในหน้า History
  (`program_exercise_id` ของ set จะเป็น `null` แต่ `exercise_id` ยังบอกชื่อท่าได้)
- เลข `exercise_order` อาจเว้นช่อง (1, 3, 4) หลังลบ → แสดงตามลำดับ ไม่ต้องโชว์เลขนี้

**ลบทั้งโปรแกรม** `DELETE /programs/{id}?confirm=true` → 204 → กลับไปหน้า `/programs`
- dialog ยืนยัน เช่น "ลบโปรแกรมนี้? ประวัติการฝึกจะยังอยู่"
- ท่าในโปรแกรมหายตาม แต่ session/set ที่เคยบันทึก**ยังอยู่**ใน History (แค่ไม่ผูกกับโปรแกรมแล้ว)

### แนะนำน้ำหนักจากครั้งก่อน (ใหม่ 2026-12-10, หน้า Logger)
`GET /programs/{id}/suggestions` → 200 list (อ่านอย่างเดียว) · โปรแกรมไม่ใช่ของเรา → 404 · ไม่ login → 401
```json
[{"program_exercise_id": 81, "exercise_id": 101, "last_session_date": "2026-12-08",
  "last_weight": "60.00", "last_reps": 11, "last_rpe": "7.0", "change_percent": 5,
  "suggested_weight": "63.0", "reason": "ทำได้ 11 ครั้ง เกินเป้า 10 → เพิ่มน้ำหนัก"}]
```
- 1 ตัวต่อท่าในโปรแกรม **เฉพาะท่าที่เคยบันทึกพร้อมน้ำหนัก** ใน workout ที่กด "เสร็จ" แล้ว
  (workout ที่เปิดอยู่ไม่นับ) · ท่าที่ไม่มีประวัติ/ท่า bodyweight → ไม่มีในรายการ ไม่ต้องแสดงอะไร
- ตัวเลขทศนิยมเป็น string (เหมือน endpoint อื่น) → ใช้ `toNumber`
- `change_percent`: `10`, `5`, `0`, `-5`, `-10` · `reason` เป็นข้อความไทยพร้อมแสดง
- แสดงในการ์ดท่าของ Logger เช่น "แนะนำ 63 kg (+5%) · ทำได้ 11 ครั้ง เกินเป้า 10" ·
  `change_percent` = 0 → "ใช้น้ำหนักเดิม 60 kg" · ใส่เป็น placeholder ของช่อง kg แทนน้ำหนักเป้าได้
- เรียก 1 ครั้งตอนเปิด Logger ที่มี `programId` · error → ไม่ต้องแสดงคำแนะนำ (ฝึกต่อได้ตามปกติ)

กฎ (คนที่ 1 ตกลงแล้ว): ดู set ที่หนักที่สุดของครั้งก่อน, reps = น้อยสุดที่น้ำหนักนั้น, RPE = สูงสุด
| ครั้งก่อน | แนะนำ |
| --- | --- |
| reps เกิน `rep_max` และ RPE ต่ำกว่าเป้า ≥ 2 | +10% |
| reps เกิน `rep_max` หรือ RPE ต่ำกว่าเป้า | +5% |
| อยู่ในเป้า | เท่าเดิม |
| RPE 10 และ reps ต่ำกว่า `rep_min` (ยังได้ ≥ 5) | −5% |
| RPE 10 และ reps < 5 | −10% |
ปัดลงทีละ 0.5 kg แต่เปลี่ยนอย่างน้อย 0.5 kg เสมอ

### แสดงชื่อวันในโปรแกรมที่บันทึกแล้ว
`program_type` ของโปรแกรมที่ generate จะเป็นชื่อวันคั่นด้วย `/` เรียงตาม `day_order`
เช่น `"Lower/Upper/Lower"` → แยกด้วย `split("/")` แล้วแปลงเป็นข้อความไทยตามตาราง `day_type`
ถ้าจำนวนไม่ตรงกับจำนวนวัน (เช่นโปรแกรมที่สร้างเอง) ให้แสดงแค่ "วันที่ N"

### ระหว่างที่ endpoint ยังไม่เสร็จ
ถ้าเรียกแล้วได้ 404 (`Not Found`) / 405 ให้แสดง "ระบบสร้างโปรแกรมยังไม่พร้อม" และทดสอบหน้าจอ
ด้วย response ตัวอย่างข้างบน (mock) ส่วนการบันทึก/Program View ใช้โปรแกรมที่สร้างผ่าน
Swagger `POST /programs` (ตัวอย่าง body อยู่ในไฟล์คนที่ 2)
ถ้า contract จริงต่างจากนี้ คนที่ 1 จะแก้ไฟล์นี้และแจ้งในกลุ่ม

### ยังไม่ทำใน demo
แก้ sets/reps ของท่าที่บันทึกแล้ว (ให้ลบแล้วเพิ่มใหม่แทน), ย้ายลำดับท่า, สไตล์แยกวันละส่วน (อก/หลัง/ขา/ไหล่+แขน),
body type/body fat, น้ำหนักเป้าหมาย/pace/แคลอรี่ (ต้องแก้ schema — **อย่าทำหน้าถาม**)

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
