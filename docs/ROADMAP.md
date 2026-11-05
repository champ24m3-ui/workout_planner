# Roadmap and validation evidence

Original SQL baseline date: 2026-10-18 (Asia/Bangkok), including embedded Tasks 1.4 and 1.5. Phase 1 is complete in source, with T01–T14 passing reported by the user. Current Phase 2 status: Task 2.1 complete locally from user-run validation, including unittest OK, live-check pass and supplied HTTP/MySQL responses. Task 2.2 demo Profile API is implemented; the user supplied an 18-test OK summary; live GET /profile returned 200 with demo data supplied by the user; Codex verified live PATCH/readback and invalid-value rejection; the user-run seven-check MySQL suite passed with a saved JSON report; Task 2.2 is complete for local demo scope; Task 2.3 is complete for local demo scope (26 isolated tests and 10 disposable-MySQL checks run by Codex on 2026-10-31); Task 2.4 manual Program API is complete for local demo scope (38 isolated tests and 11 disposable-MySQL checks on 2026-11-04); Task 2.5 Session & Set Log API is implemented and locally tested (51 isolated tests and 18 disposable-MySQL checks on 2026-11-04); complete for local demo scope.

## Final goal and intended development path

Smart Workout Planner's final goal is a **complete user-facing application** for personalized workout planning and workout logging. Database and Backend API completion are intermediate milestones. Project completion requires a usable frontend connected to workout logic, APIs, and persistent data, followed by integrated application validation and an agreed demo/deployment handoff.

The canonical plan is the user's original six phases, restored on 2026-11-05,
with AI details nested within the existing tasks. There are **26 numbered tasks
and one separate Mini E2E checkpoint**, not 17 tasks or seven phases.
The earlier seven-stage development path is superseded by this structure;
Integration belongs to Task 4.5. Historical evidence below is preserved.

**Phase 1 Database → Phase 2 Backend → Phase 3 Workout Logic + AI → Mini E2E → Phase 4 Frontend + API Integration → Phase 5 Full Testing → Phase 6 Presentation & Demo**

| Stage | Intended outcome | Current status |
| --- | --- | --- |
| Phase 1 — Database Foundation | Tasks 1.1–1.5 (5): schema, equipment, exercises, mock users, SQL checks | Complete in source; user reports T01–T14 passed; result sets not independently reviewed |
| Phase 2 — Backend Foundation (FastAPI) | Tasks 2.1–2.5 (5): setup, profile, equipment/exercises, programs, sessions/sets | Complete within the recorded local foundation/demo scopes; not production authentication or full-app acceptance |
| Phase 3 — Workout Logic (The Brain) | Tasks 3.1–3.5 (5): generator, filtering, prescriptions, statistics, auto-regulation; AI details below | Not started; detailed rules/provider/API contracts require agreement |
| Phase 4 — Frontend (React + Tailwind) | Tasks 4.1–4.5 (5): onboarding, dashboard, program view, logger, API integration | Not started; React + Tailwind is specified by the original user plan; detailed UI remains to be agreed |
| Phase 5 — Full Testing | Tasks 5.1–5.3 (3): complete user flow, generation/adaptation, database/mobile checks | Not started; prior backend checks retain their own scope |
| Phase 6 — Presentation & Demo | Tasks 6.1–6.3 (3): deployment, demo data, storytelling | Not started; environment and acceptance details require agreement |

Progress: 10 numbered tasks have the source/local acceptance described below;
16 numbered tasks and the Mini E2E checkpoint remain unstarted. These counts
are task counts, not a percentage of effort or full-product completion.
Tests accompany every implementation task; Phase 5 validates the complete app.
The user has confirmed the six-phase structure and task titles. The technical
details below are planning proposals wherever a decision remains open; this
documentation does not authorize starting implementation of Task 3.1.

## Repository handoff — 2026-10-24

Retained the existing backend/database/docs layout, added shared agent
instructions (`AGENTS.md`, `CLAUDE.md`) and a
[new-machine collaboration guide](TEAM_SETUP.md), expanded the repository tree,
and excluded machine-specific editor files. This prepares the existing source
for the GitHub repository; it does not start Task 2.3 or change API/database
behavior. Dependency versions remain unpinned. New-machine installation and
runtime acceptance must be checked on that machine; prior evidence below is
unchanged. Original SQL copies retain their recorded SHA-256.

## Status definitions

**Complete in source** means the requested SQL implementation exists in the uploaded final file and was inspected. It does not claim that the SQL has been executed successfully. **Not started** means the relevant task or stage has no credited implementation. A saved query containing PASS/FAIL expressions is not a saved PASS result.

## Phase 1 — Database foundation

Phase 1 is complete at the SQL-source level for Tasks 1.1–1.5. The user reports T01–T14 passed; full result sets have not been independently reviewed. The table below records the original SQL-source review limits. Task 2.1 local backend validation is recorded separately under Phase 2 and does not establish full SQL constraint or application acceptance.

| Task | Status | Source evidence | Verification limit |
| --- | --- | --- | --- |
| 1.1 Create tables | Complete in source | 11 CREATE TABLE definitions, FKs, checks, unique keys | No live DDL import or constraint enforcement test |
| 1.2 Seed equipment | Complete in source | 22 equipment rows; lookup variables by equipment_name | Counts checked statically |
| 1.3 Seed exercises | Complete in source | 301 system rows; all mappings resolve; no duplicate seed names; valid positive rep ranges | Seed not imported into MySQL here |
| 1.4 Mock data | Complete in source | Transactional demo user/profile/equipment upsert and demo-only equipment cleanup | Re-run and rollback behavior inspected, not executed |
| 1.5 Test queries | Complete in source | T01–T14, profile/equipment inspection and candidate queries | All live PASS/FAIL outputs remain unverified |

## Task 1.5 acceptance checklist

| Check | Expected pristine baseline | Evidence in this review |
| --- | --- | --- |
| T01_tables | 11 base tables | 11 definitions counted |
| T02_equipment | 22 rows | 22 source tuples counted |
| T03_system_exercises | 301 rows with NULL creator | 301 source tuples checked |
| T04_demo_user | One row for demo@gmail.com | Upsert and unique email inspected |
| T05_demo_profile | One profile for demo user | Upsert and unique user_id inspected |
| T06_demo_equipment | Two links | Two inserts and cleanup inspected |
| T07_profile_values | Beginner / Build muscle / Home / 3 / 60 / FALSE | Source values inspected |
| T08_equipment_names | Bodyweight and Dumbbell, one each | Source values inspected |
| T09_duplicate_system_names | Zero duplicate-name groups | No duplicate seed names statically |
| T10_missing_equipment | Zero missing references | All source mappings resolve |
| T11_rep_ranges | Zero nonpositive or reversed ranges | All seed ranges checked; SQL predicate permits NULLs |
| T12_mapping | Every one of 14 expected mappings PASS | All 14 source mappings checked |
| T13_eligible_system_count | 92 | 43 + 49 source rows |
| T14_eligible_by_equipment | Bodyweight 43; Dumbbell 49 | Source distribution checked |

The initial FINAL VALIDATION block additionally shows tables, equipment, exercise counts/distribution, missing equipment, rep-range violations, duplicate names, and important mappings. It precedes the demo section. Later inspection queries show demo profile/equipment, equipment candidates restricted to system/own custom rows, and counts by equipment.

Before claiming runtime acceptance, execute only in an approved disposable environment as described in README.md, retain the server version and all result sets, verify every expected row is present, and record failures. These queries do not cover negative constraint tests, program ownership, API contracts, or recommendation quality. Do not reset an existing database just to refresh baseline counts.

## Phase 2 — Backend implementation and validation

### Task 2.5 implementation and local checks — 2026-11-04

The user requested live and retrospective result entry, saved-result editing,
and permanent whole-session deletion after confirmation. The
[approved Session & Set Log design](superpowers/specs/2026-11-04-session-set-log-api-design.md)
separates those confirmed requirements from proposed routes, kg/time conventions,
individual-set deletion, reference/duplicate rules and the confirmation boundary.
The user approved the detailed design on 2026-11-04. The
[implementation plan](superpowers/plans/2026-11-04-session-set-log-api.md) covers
contract/persistence, disposable MySQL acceptance and final review/documentation.
Implemented all eight routes: initial live/retrospective session creation,
list/detail, header PATCH, batch append, set PATCH, set DELETE and confirmed
session DELETE. New loads use kg; new datetimes are explicit Asia/Bangkok wall
times at second precision. API confirmation requires exact confirm=true;
the actual user dialog belongs to the later frontend.

Codex directly ran 51 isolated tests (13 new Session HTTP tests) and 18 checks
on MySQL 8.0.46 with an owned eight-table synthetic fixture. Checks include
planned/ad hoc references, legacy/owner scoping, partial-update preservation,
decimals/null/defaults, equipment-independent history, duplicate positions,
injected errors after actual INSERT/UPDATE/DELETE including cascade, and
coordinated duplicate/nonoverlapping appends, edits and delete/append in both
orders. A legacy foreign-program regression was observed failing before
the owner-check fix. Independent review found a legacy planned-link repair
issue; an isolated test failed before the localized fix, and the final 51/18
checks passed, including real-MySQL child/result preservation during repair.

Saved report: backend/test-results/swp_session_test_1f60d92f90a945ccbac3114639847160.json.
It records passed true, tests_run 18, no failed/error tests, fixture removed
and all 11 source tables/schema unchanged. Independent review completed; its legacy unlink finding was reproduced and fixed.
These are fake-database and real-MySQL in-process HTTP checks; network/browser,
frontend dialogs, real outages/failed commits and production are not claimed.
Prior task evidence remains historical. Workout Logic/AI and frontend are unstarted.

### Task 2.4 local demo acceptance — 2026-11-04

Implemented the user-approved [manual program design](superpowers/specs/2026-11-04-program-api-design.md)
and [plan](superpowers/plans/2026-11-04-program-api.md): POST /programs,
GET /programs and GET /programs/{program_id}, existing demo identity, kg for new
loads, equipment/visibility checks, exact decimals/nulls and atomic persistence.
Program generation and program edit/delete remain deferred. Task 2.5 evidence
is recorded above; these earlier Task 2.4 checks do not validate session routes.

Codex directly executed the full isolated suite: 38 tests passed (12 new program
tests). The disposable six-table MySQL runner passed 11 checks on MySQL 8.0.46,
including real header/child INSERT rollback after injected errors, owner scoping,
legacy/empty reads, decimals/nulls, creation/removal races in both orders, and
two concurrent creates. Saved local report:
backend/test-results/swp_program_test_80a9cdf91db642b4bc21ebc6f7434d42.json.
It records passed true, no failed/error tests, test_database_removed true, and
source_schema_and_data_unchanged true (all 11 source tables/schema hashed).
The runner uses synthetic data and in-process HTTP, without Uvicorn/network,
browser, real outage/failed-commit, AI or production authentication acceptance.

Historical Task 2.2 update (2026-10-20; Task 2.3 status superseded by the 2026-10-31 section below): Task 2.2 implements the approved demo-only
`GET /profile` and `PATCH /profile`, field validation, partial updates, complete
first creation, transaction cleanup, and sanitized database errors. Added isolated
tests in `backend/tests/test_profile.py`. After Codex's interpreter attempt
failed with `Access is denied`, the user supplied the discovery result:
`Ran 18 tests in 0.974s` and `OK` (7 foundation tests and 11 profile tests).
The isolated suite passed on this user-supplied summary; no per-test log was
supplied and Codex did not run it. The user subsequently supplied Swagger
`GET /profile` HTTP 200 with profile/user IDs 1/1, Beginner, Build muscle, Home,
3 days/week, and 60 minutes/session. This confirms the local live read path
from supplied output. Codex later verified live PATCH persistence via subsequent
GET, preservation of all omitted response fields, and rejection of 8 days with
422 and unchanged data. The user subsequently ran the seven-check real-MySQL
suite with `passed: true`, no failed/error tests, successful temporary-database
cleanup, and unchanged source hashes. Codex reviewed the saved JSON report.
Task 2.2 is complete within local demo scope; Tasks 2.3–2.5 are not started.

The user subsequently supplied PATCH /profile HTTP 200 with days_per_week 4
and minutes_per_session 1 (previous GET showed 60 minutes). The user then supplied
the generated curl showing only days_per_week 4. Codex read the live API at
4 days/1 minute, PATCHed days only to 5, verified GET at 5 days/1 minute with
other returned fields unchanged, rejected an 8-day PATCH with 422, verified no
change, restored days to 4, and confirmed GET exactly matched the initial
response. The earlier duration change was not reproduced and its origin remains
unknown. The user subsequently explicitly requested 60 minutes. Codex PATCHed
only minutes_per_session to 60 and verified it with GET; days remained 4 and
all other returned fields were unchanged. Current demo availability is 4 days
per week and 60 minutes per session. These checks do not independently inspect MySQL or
profile fields absent from the API response.

The remaining database checks were completed using the automated runner:
`python -m backend.verify_profile_mysql` (see
[run instructions](../backend/README.md#task-22--disposable-mysql-acceptance-checks)).
It prepares exact baseline users/profile tables in a new uniquely named test
database, runs seven real-MySQL/in-process HTTP checks including fault-injected
rollback and coordinated concurrent creation, removes its own test database,
and compares source schema/seed/demo hashes. Codex could not execute Python,
but the user ran it and supplied a successful seven-test JSON result. Codex
also read the matching saved report at
`backend/test-results/swp_profile_test_36c3f3b5752b4878ab6f52491e5b0705.json`.
It records `passed: true`, `test_checks_passed: true`, no failed/error tests,
`test_database_removed: true`, and `source_schema_seed_and_demo_unchanged: true`.
This establishes real-MySQL, in-process HTTP acceptance for these cases.
Rollback was tested using injected application failures after real SQL writes;
server outages and commit failures were not tested against real MySQL.

### Task 2.1 prior local acceptance

Current update (2026-10-18): the user authorized clean Task 2.1 implementation and
reports the SQL T01–T14 checks passed. That SQL result is user-reported; no result
sets were independently reviewed here. The documentation-baseline statements
above describe the earlier review.

Task 2.1 now includes configuration, a synchronous SQLAlchemy/PyMySQL engine,
FastAPI lifespan cleanup, `GET /health`, `GET /health/db`, isolated tests, and a
read-only live verification command. The existing `.env` was not overwritten.
No table, seed, or domain API was changed. Codex cannot execute the user's Python
in its environment. The user installed dependencies through VS Code CMD in the
existing root `.venv` and reported `backend.verify_live` passed. The complete JSON
was not supplied. Actual curl responses were supplied on 2026-10-18:
`GET /health` returned HTTP 200 with `{"status":"ok"}` and `GET /health/db`
returned HTTP 200 with `{"status":"ok","database":"connected"}`, served by
Uvicorn. This verifies local HTTP and MySQL success paths. The user subsequently
reported `unittest discover -s backend/tests -v` returned `OK`, covering isolated
failure/config/cleanup checks. Full unittest and live-check output was not supplied;
Codex did not execute these commands. Local Task 2.1 acceptance is complete on this
evidence; no production acceptance is claimed. See [run instructions](../backend/README.md).

The following sequence keeps the original task boundaries. Tasks 2.2–2.5 were separately authorized; Task 2.4 manual creation/list/detail was accepted on 2026-11-04. Task 2.5 is implemented and locally tested; complete for local demo scope.

| Task | Intended scope | Status | Acceptance needed when authorized |
| --- | --- | --- | --- |
| 2.1 FastAPI setup | Clean project setup, configuration, connection lifecycle | Complete locally from user-run validation | User reports unittest OK and live check passed; real HTTP 200 outputs supplied; full unittest/live-check logs not supplied |
| 2.2 Profile API | Demo profile read/update and complete first creation against existing fields | Complete for local demo scope | 18 isolated tests (user summary), live HTTP GET/PATCH/readback and invalid-value checks by Codex, seven real-MySQL checks (reviewed saved user-run report); no production acceptance |
| 2.3 Equipment & Exercise API | Catalog, delta updates of user equipment, visible/eligible exercises | Complete for local demo scope | 26 isolated tests and 10 real-MySQL checks passed directly; custom writes/preferences and production authentication excluded |
| 2.4 Program API | Manual program creation and list/detail | Complete for local demo scope | Full 38-test isolated suite and 11 real-MySQL checks; atomic writes, ownership, exact decimals/nulls and races; no generation or edit/delete |
| 2.5 Session & Set Log API | Live/retrospective entry, edits, set and confirmed session deletion | Implemented and locally tested; complete for local demo scope | Full 51-test isolated suite and 18 real-MySQL checks; ownership, associations, precision/nulls, rollback/cascade and races; no frontend/production acceptance |

Detailed endpoint paths, contracts, dependency versions, authentication, error responses, and test fixtures must be agreed when the relevant task is started. A table existing in Phase 1 does not complete its Phase 2 API.

## Task 2.3 — Local demo acceptance (2026-10-31)

Implemented the separately approved equipment catalog, current selections,
multi-item delta updates and visible/eligible exercise reads. PATCH adds/removes
only specified links; unmentioned equipment remains selected. No PUT replacement,
custom exercise writes, preferences, AI, schema or seed changes are included.

Codex directly ran from the repository root with the existing .venv:

- `python -m unittest discover -s backend/tests -v`: 26 tests passed, including
  8 new equipment HTTP/fake-database contract and failure tests.
- `python -m backend.verify_equipment_mysql`: 10 checks passed on MySQL 8.0.46,
  using in-process HTTP against four exact baseline table definitions with
  synthetic fixture data in a newly created random-name database. Covered
  catalog reads, nullable values, visibility, compatibility, multi-item deltas,
  preservation, no-ops, invalid input, missing user, empty selections, failures
  after real DELETE/INSERT, and overlapping delta requests.

Saved local report:
`backend/test-results/swp_equipment_test_1959c48d65e44e24a4220272271d68e7.json`.
It records `passed: true`, `tests_run: 10`, no failed/error tests,
`test_database_removed: true`, and
`source_schema_seed_profile_and_equipment_unchanged: true`. The compared source
data covers equipment/exercise masters, demo profile and all user-equipment
links. The runner did not execute the baseline reset or write source data.
Both SQL copies retain baseline SHA-256
`6b9459a2169880d535137d1b0c563bd558c00fcc5b3c4839553cd89702db36a1`.

Task 2.3 is complete for local demo scope. No new Uvicorn/network, browser,
real outage, failed-commit or production authentication acceptance is claimed.
The tests use synthetic exercises, not a fresh import/validation of all 301
seed rows. This is historical Task 2.3 evidence; Task 2.4 and Task 2.5 evidence
is recorded above. Later application stages remain not started.
See [contract](BACKEND_SPEC.md#task-23--approved-demo-equipment-and-exercise-contract)
and [rerun instructions](../backend/README.md#task-23--demo-equipment-and-exercise-api).

## Phase 3 — Workout Logic (The Brain)

สถานะ: **ยังไม่เริ่มทั้ง 5 Tasks** เลขและเป้าหมายคงตามแผนเดิมของผู้ใช้
รายละเอียด AI ต่อไปนี้เป็นแผนประกอบ ไม่ใช่ Tasks หลักเพิ่มอีก 7 งาน

| Task เดิม | ขอบเขตเดิม + รายละเอียด AI ที่เสนอ | เกณฑ์ตรวจรับที่ต้องกำหนดก่อนทำ |
| --- | --- | --- |
| 3.1 Program Generator ★ | แปลง Profile/Goal/วันและเวลาฝึกเป็น Split และโปรแกรม; เตรียมข้อมูล เรียก AI ฝั่ง Backend ให้คืน structured proposal พร้อมเหตุผล ตรวจผลก่อนเสนอให้ผู้ใช้ตรวจและบันทึก | ตกลง provider/model, งบ/โควตา, input/output และ API contract, Split/กติกาฝึก, review/save/regenerate; บันทึกครบหรือ rollback ทั้งโปรแกรม; ไม่มีข้อมูลหรือ AI ล้มเหลวต้องไม่บันทึกโปรแกรมไม่สมบูรณ์ |
| 3.2 Exercise Filtering | กรอง system/own exercises ตามอุปกรณ์ที่เลือกและ Preferences ก่อนส่งตัวเลือกให้ AI; ตรวจ IDs ที่ AI คืนมาอีกครั้ง | ตกลงวิธีอ่าน/แก้ favorite/excluded และลำดับความสำคัญ; ห้ามสมมติว่ามี Preferences API แล้ว; ท่าที่ไม่รู้จัก ไม่ใช่ของผู้ใช้ หรืออุปกรณ์ไม่รองรับต้องไม่ผ่าน; กรณีไม่มีท่าต้องมีผลลัพธ์ชัดเจน |
| 3.3 Sets / Reps / Rest Logic | กำหนดและตรวจ sets/reps/rest/effort ตามกฎที่ตกลง; AI เสนอภายในขอบเขตนั้นได้; Target Weight แรกที่ยังไม่ทราบเป็น NULL | ตกลงช่วงตาม Goal/Level, เวลาโดยประมาณ, fatigue/stretch และกติกาท่าที่ใช้เวลา/ระยะทาง; ตรวจ numeric ranges, ordering, schedule และ SQL precision; ห้ามแทน NULL ด้วย 0 หรือเดาน้ำหนักแรก |
| 3.4 Statistics | คำนวณ estimated 1RM และ Volume จากผลจริงด้วย Backend; AI อาจช่วยอธิบายค่าที่คำนวณแล้ว | ตกลงสูตร ข้อมูลที่นำมาคำนวณ หน่วย การปัดเศษ และกรณี reps=0/ไม่ครบ/น้ำหนักไม่ทราบ/Bodyweight; มีตัวอย่างคำนวณที่ตรวจผลได้; ห้ามให้ AI แต่งค่าสถิติ |
| 3.5 Auto-regulation | ใช้ผลจริงและ RPE/RIR เสนอเป้าหมายเซสชันถัดไป; Backend ตรวจข้อจำกัดก่อนใช้; AI ช่วยอธิบายได้ | ตกลงเพิ่ม/คง/ลดเป้าหมาย, ขนาดการปรับ, fatigue, ข้อมูลหายหรือ RPE/RIR ขัดกัน, การยืนยันและการเก็บเป้าหมายใหม่; ไม่แก้ผลฝึกย้อนหลังหรือเพิ่ม schema/API โดยปริยาย |

**แนวแบ่งหน้าที่ที่เสนอ:** AI ช่วยวิเคราะห์และเสนอโปรแกรม/เหตุผล;
Backend เป็นผู้กรอง ตรวจเงื่อนไข คำนวณสถิติ ตรวจการปรับเป้าหมาย และบันทึก
กฎและสูตรต้องตกลงก่อนเขียน ไม่ใช่ให้โมเดลตัดสินโดยไม่มีเกณฑ์ตรวจรับ
Provider/model ยังไม่ถูกเลือก; Gemini เป็นตัวเลือกเดิม ไม่รับรองการใช้ฟรี

**ลำดับทำงานที่เสนอ:** เริ่มตกลง contract ของ 3.1 พร้อม dependencies ของ
3.2/3.3 แล้วทำ filtering และ parameter validation ให้พร้อมก่อนรับผล Generator
การคงเลข Task ไม่บังคับให้เขียน 3.1 จบโดยไม่มีตัวกรอง จากนั้นทำ 3.4 และ 3.5
ใช้ APIs เดิมของ 2.2–2.5; การรองรับจัดเก็บเป้าหมายที่ปรับแล้วต้องออกแบบเพิ่ม
เพราะ Task 2.4 ปัจจุบันไม่มี Program edit/delete

### Mini E2E Test ★ — จุดตรวจหลัง Phase 3

- [ ] Mock User → Gen 1 Day Program → Start Session → Log 1 Set → Check MySQL

ใช้ข้อมูลสังเคราะห์ในฐานทดสอบที่ได้รับอนุญาต ตรวจ program/prescriptions,
session/set associations และค่าที่บันทึกจริง รวมถึง target_weight=NULL เมื่อ
ยังไม่รู้ค่าแรก ไม่รัน baseline reset บนข้อมูลเดิม รายงาน mock/provider จริง,
in-process HTTP/network และ MySQL แยกกัน
เสนอให้ลอง flow สั้นนี้ทันทีที่ 3.1–3.3 พร้อม แล้วตรวจซ้ำเป็น checkpoint เมื่อ
จบ Phase 3; ไม่ทดแทนการตรวจ 3.4/3.5 หรือ Full Testing ใน Phase 5

## Phase 4 — Frontend (React + Tailwind)

สถานะ: **ยังไม่เริ่ม** เทคโนโลยี React + Tailwind คงตามแผนเดิม

| Task | ขอบเขตเดิม + จุดเชื่อม AI | เกณฑ์ตรวจรับที่ต้องออกแบบ |
| --- | --- | --- |
| 4.1 Onboarding | รับ Profile & Equipment | โหลด/แก้ไขและบันทึกผ่าน APIs จริง; validation และ missing data ชัดเจน |
| 4.2 Dashboard | ภาพรวมโปรแกรมปัจจุบัน | สถานะโปรแกรม สรุปข้อมูลจริง และ empty/loading/error; วิธีเลือกโปรแกรมปัจจุบันต้องตกลง |
| 4.3 Program View | ดูตารางฝึกแต่ละวัน | แสดง targets/น้ำหนักไม่ทราบ เหตุผล AI และ review/save/regenerate ตาม contract ที่ตกลง |
| 4.4 Workout Logger | บันทึก RPE/RIR/เวลาพัก | รองรับ live/ย้อนหลัง/แก้ไขตาม API เดิม; ยืนยันก่อนลบทั้งเซสชัน; แสดงผลการปรับเป้าหมายตามแบบที่ตกลง |
| 4.5 API Integration | ต่อหน้าบ้านกับหลังบ้าน | ครบเส้นทาง profile/equipment → generate/review/save → log → statistics/adaptation; รับมือ AI timeout/quota/invalid output และ DB/API errors |

Integration อยู่ใน Task 4.5 ไม่ใช่ Phase เพิ่ม หน้าจอควรเชื่อม API ระหว่างพัฒนา
แต่ Task 4.5 ตรวจการเชื่อมต่อครบ flow; การออกแบบหน้าย่อยและ UI ยังต้องตกลง

## Phase 5 — Full Testing

สถานะ: **ยังไม่เริ่ม**

| Task | ขอบเขตเดิม + การตรวจ AI |
| --- | --- |
| 5.1 Complete User Flow | ตั้งแต่สมัคร/เริ่มใช้จนฝึกเสร็จ; ปัจจุบันมีเฉพาะ demo identity ไม่มีสมัคร/login ต้องตกลง identity scope ก่อนออกแบบและทดสอบ ห้ามถือว่า onboarding เท่ากับสมัครบัญชี |
| 5.2 Program Generation & Auto-regulation Test | ใช้ synthetic profiles หลาย Goal/Level/อุปกรณ์/เวลา ตรวจคุณภาพโปรแกรมกับ rubric ที่ตกลง รวมถึง adjustment และกรณี AI ล้มเหลว; แยก mocked กับ actual-provider evidence |
| 5.3 Database Validation & Mobile UI/UX Check | ตรวจ persistence/ownership/atomic writes/ข้อมูลย้อนหลังและ NULL; ทดสอบ flow ผ่านจอมือถือจริงหรือ browser ตามขอบเขตที่ตกลงและบอกวิธีตรวจ |

## Phase 6 — Presentation & Demo

สถานะ: **ยังไม่เริ่ม**

| Task | ขอบเขตเดิม + รายละเอียด AI |
| --- | --- |
| 6.1 Deployment | ตกลง hosting, access/authentication, server-side secrets, DB setup, provider quota/cost และวิธีรัน; ไม่เปิด demo API สู่สาธารณะโดยปริยาย |
| 6.2 Demo Data Preparation | เตรียมข้อมูลสังเคราะห์และผลฝึกที่แสดง progression ได้อย่างสอดคล้อง; ระบุชัดว่าข้อมูลจำลอง; ไม่ reset ข้อมูลเดิมอัตโนมัติ |
| 6.3 Demo Scenario ★ | Beginner → Gen ตาราง → เล่นจริง/บันทึกผล → ตารางปรับเอง; แสดง input/output และค่าก่อน–หลังที่ตรวจได้; ระบุ live AI หรือ mock/replay อย่างตรงไปตรงมา และเตรียมวิธีสาธิตเมื่อบริการไม่พร้อมตามที่ตกลง |

### สิ่งที่ต้องตกลงก่อนเริ่ม Task 3.1

Provider/model และงบ, minimum outbound data, training rules และ output/API
contract, review/save behavior และเกณฑ์คุณภาพ ต้องถามก่อนตัดสินใจตามกติกา
โปรเจกต์ ข้อตกลงต่อมาที่ต้องเตรียมคือ Preferences contract (3.2), สูตรและ
ข้อจำกัดสถิติ (3.4), progression/persistence (3.5), identity scope (5.1),
deployment target (6.1) ข้อที่ยังไม่ตกลงไม่ขวางการจัดแผน แต่ขวางการเขียน
พฤติกรรมที่ขึ้นกับข้อนั้น การปรับเอกสารครั้งนี้ไม่เริ่ม feature ใด

### AI-assisted workout program design

Added to the plan at the user's request on 2026-10-25; mapped back into the
original six phases on 2026-11-05. Goal: use AI to analyze
available user data and propose a personalized workout program, with backend
checks before persistence. Gemini is a candidate, not a finalized provider/model
or a guarantee of free usage. WL-AI-1–7 are retained as supporting checklist
references, not extra numbered tasks or replacement Phase 3 tasks.
All AI checklist items remain **Not started**.

| Supporting reference | Canonical tasks it supports |
| --- | --- |
| WL-AI-1 Requirements and evaluation | 3.1–3.3 rules/contracts; 3.4/3.5 rules agreed before their own work; 5.2 evaluation |
| WL-AI-2 Input preparation | 3.1 profile input, 3.2 filtering, 3.3 parameter metadata |
| WL-AI-3 AI integration | 3.1 structured proposal and explanation |
| WL-AI-4 Backend validation | 3.1–3.3 generation validation; 3.5 adjustment checks |
| WL-AI-5 Persistence and UI integration | 3.1 atomic save via existing program operations; 3.5 adjustment storage design; 4.3/4.5 UI integration |
| WL-AI-6 Failure and usage handling | 3.1 provider failures/usage controls; 4.5 feedback; 6.1 deployment configuration |
| WL-AI-7 Evaluation and acceptance | Phase 3 checks/Mini E2E, 5.2 full evaluation, 6.3 demo evidence |

This mapping does not replace the explicit Statistics task 3.4 or
Auto-regulation task 3.5; both need their own implementation and acceptance.

| Task | Planned work and purpose | Acceptance to establish before implementation | Status |
| --- | --- | --- | --- |
| WL-AI-1 Requirements and evaluation | Agree provider/model, budget/quota, minimum outbound data, training rules, and output contract | Approved rules for selection, split, volume, time estimates, first load, fatigue/stretch handling; quality/safety rubric; missing-data and review/save decisions | Not started |
| WL-AI-2 Input preparation | Build inputs from profile, available equipment, and eligible catalog metadata | Only system/own visible exercises compatible with explicit equipment selections; required inputs checked; no invented missing values or unnecessary identifiers | Not started |
| WL-AI-3 AI integration | Request a structured program proposal and explanation through a server-side provider client | Agreed output schema; server-side secret handling; distinguish actual provider checks from mocked responses; no direct AI database writes | Not started |
| WL-AI-4 Backend validation | Check proposals before use or saving | Reject unknown/ineligible IDs, ownership mismatches, invalid ordering/ranges, and violations of agreed schedule/time/training rules; preserve unknown initial load as NULL | Not started |
| WL-AI-5 Program persistence and UI integration | Connect accepted proposals to Program API and the later frontend flow | Existing programs/program_exercises mappings; atomic writes/readback; agreed user review/save/regeneration behavior; explanation display/storage decided without implicit schema changes | Not started |
| WL-AI-6 Failure and usage handling | Handle invalid output, timeouts, quota limits, and service failures | Agreed bounded retries and cost controls; rejected/failed generation does not save a partial program; explicit fallback behavior; viewing a saved program needs no new generation | Not started |
| WL-AI-7 Evaluation and acceptance | Evaluate program quality and complete user flows | Synthetic profiles across goals/levels/equipment/availability; agreed rubric and failure cases; actual provider evidence kept separate from isolated/mock and database/integration evidence | Not started |

Dependencies: Task 2.2 supplies the approved demo profile; Task 2.3 supplies
equipment/catalog access, and Task 2.4 supplies manual program persistence/reads. Task 2.5
is relevant when workout history is included. API storage operations do not
complete AI generation. Endpoint paths and the generation-versus-CRUD boundary
must be agreed before Phase 3 implementation. Tasks 2.3–2.5 retain their later
local acceptance above; this plan does not change the approved demo identity.

Frontend planning must include generation progress, validation/failure feedback,
program viewing, and the agreed review/save flow. Integration and full-application
testing must cover these AI flows; demo/deployment planning must include provider
configuration, quota/budget assumptions, and behavior when the service is unavailable.

Preferences, adaptive progression, health/injury inputs, and their data contracts
remain subject to clarification. No medical suitability or program-quality pass
is claimed. This update changes documentation only; no AI request, API/runtime
test, schema change, or database write was performed. See
[planned product scope](PROJECT_SPEC.md#ai-assisted-workout-program-design--planned-scope-2026-10-25)
and [backend integration boundaries](BACKEND_SPEC.md#planned-ai-integration-boundary).

The project remains in progress after database or Backend API completion. Final completion requires the agreed user flows to work through the integrated application, supporting test evidence, and a successful demo/deployment handoff against the agreed criteria. Local Task 2.1 and Task 2.2 acceptance is limited to the backend foundation and demo Profile API; it does not establish full application or production acceptance.
