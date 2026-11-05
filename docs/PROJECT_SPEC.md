# Project specification

Original SQL baseline date: 2026-10-18 (Asia/Bangkok). Source: `Project_add_Equipment.sql`, read in full including embedded Tasks 1.4 and 1.5. Phase 1 SQL implementation is complete in source; the user reports T01–T14 passed, but saved results were not independently reviewed here. Task 2.1 is complete for the local foundation scope from user-run validation and supplied HTTP/MySQL responses. Task 2.2 demo Profile API is implemented; the user supplied an 18-test OK summary; live GET /profile returned 200 with demo data supplied by the user; Codex verified live PATCH/readback and invalid-value rejection; the user-run seven-check MySQL suite passed with a saved JSON report; Task 2.2 is complete for local demo scope; Task 2.3 is complete for the local demo scope (26 isolated tests and 10 disposable-MySQL checks run by Codex on 2026-10-31); Task 2.4 manual Program API is complete for local demo scope (38 isolated tests and 11 disposable-MySQL checks on 2026-11-04); Task 2.5 Session & Set Log API is implemented and locally tested (51 isolated tests and 18 disposable-MySQL checks on 2026-11-04); complete for local demo scope. Application goal and development path clarified on 2026-10-20.

## Purpose and evidence boundary

Smart Workout Planner's final goal is to become a **complete user-facing application** for personalized workout planning using profile information and available equipment, with workout programs and workout logging. The database and Backend API are foundations within that product, and completing them alone does not complete the project.

The intended development path is:

**Phase 1 Database → Phase 2 Backend → Phase 3 Workout Logic + AI → Mini E2E → Phase 4 Frontend + API Integration → Phase 5 Full Testing → Phase 6 Presentation & Demo**

The user's original plan was restored on 2026-11-05: **6 phases, 26 numbered
tasks and one separate Mini E2E checkpoint**. Ten tasks retain their existing
source/local acceptance; the other 16 and Mini E2E are not started. The
[roadmap](ROADMAP.md) is the canonical task list. AI details are nested within
the original tasks; WL-AI-1–7 remain supporting references and are not added to
the task count. This replaces the previous seven-stage presentation.

The intended user experience is to manage a workout profile and available equipment, receive and view a workout program, and record sessions and actual set results through the frontend application. Integration must connect these user flows to the Backend API, workout logic, and persistent database. The final delivery includes testing the integrated application and preparing it for demonstration or deployment in an agreed environment.

The current implementation consists of the SQL/database foundation, project documentation, the locally validated Task 2.1 backend foundation, and the Task 2.2 demo Profile API with an 18-test OK summary supplied by the user and live GET /profile 200 confirmed from user-supplied output; live PATCH/readback and invalid-value rejection verified by Codex; seven real-MySQL checks passed (saved user-run report); Task 2.2 complete for local demo scope. This document distinguishes existing storage and backend capabilities from planned application behavior; workout logic and the frontend have not been implemented.

Task 2.3 additionally implements demo equipment selections and visible/eligible
exercise reads, directly validated with 26 isolated tests and 10 disposable-MySQL
checks on 2026-10-31. It is complete within the local demo scope described below.

## SQL-backed domain scope

| Capability supported by storage | Existing tables | What is evidenced |
| --- | --- | --- |
| User identity and profile | users, user_profiles | Unique email; optional one-to-one profile; workout availability and goal fields |
| Weight history | body_measurements | Timestamped positive body weight per user |
| Equipment inventory | equipment, user_equipment | 22 equipment types; unique user/equipment pair |
| Exercise catalog and custom ownership | exercises | 301 system exercises; one required equipment per exercise; nullable creator |
| Favorites and exclusions | user_exercise_preferences | One favorite/excluded value per user/exercise |
| Workout program structure | programs, program_exercises | Program dates; day/exercise ordering; set, rep, load, effort, rest targets |
| Sessions and actual sets | workout_sessions, set_logs | Optional program association; planned or ad hoc exercise logs; actual effort and completion |

Task 1.4 populates only users, user_profiles, and user_equipment. It does not populate measurements, preferences, programs, planned exercises, sessions, or set logs. Those six tables are defined but have no sample rows inserted by this SQL.

## Demonstrated selection behavior

Task 1.5 joins user_equipment to exercises by equipment_id and limits candidates to system exercises or exercises created by the selected user. The fixed demo owns Bodyweight and Dumbbell and has 92 eligible system exercises. This is an equipment candidate query, not a complete workout recommendation. It does not filter exclusions, fitness level, goal, fatigue, schedule, or stretch preference.

## Planned application scope

Phase 2 uses Python + FastAPI + SQLAlchemy + MySQL for the Backend API. Tasks 2.1–2.3 retain their recorded local acceptance. Task 2.4 now creates and reads manually supplied programs for the existing demo identity, with kg for new loads, equipment/visibility checks and atomic writes. The full isolated suite passed 38 tests and 11 disposable-MySQL checks passed on 2026-11-04. Task 2.5 is implemented and locally tested; complete for local demo scope. Authentication, generation rules, adaptive progression, and deployment remain undecided; manual persistence does not complete those features.

### Approved Task 2.5 scope (2026-11-04)

The user approved live, retrospective and mixed entry with saved-result editing
and whole-session deletion after confirmation. Session APIs now create/read
sessions, append actual sets, edit headers/sets and delete sets or a confirmed
whole session. New loads use kg and explicit times use Asia/Bangkok wall values.
Actual history does not require today's equipment selection, does not overwrite
program targets and never invents missing results. Schema/demo identity remain.
Full isolated suite: 51 passed; real-MySQL/in-process HTTP: 18 passed, fixture
removed and all 11 source table/schema hashes unchanged. Complete for local demo scope.
The actual confirmation dialog is a later frontend responsibility; no browser
or production acceptance is claimed.

### Approved Task 2.3 scope (2026-10-31)

The existing demo identity reads the equipment catalog, current selections,
visible exercises and equipment-eligible exercises. A single PATCH independently
adds/removes multiple equipment links and preserves every unmentioned link.
Repeated additions and absent removals succeed without duplicate links; overlap,
duplicates, unknown IDs and malformed input reject the whole request. Changes
are atomic. Bodyweight must be explicitly selected; empty selections yield no
eligible exercises. Candidates apply no preferences, profile or AI training rules.
Custom exercise writes, favorites/exclusions and later APIs are outside this task.
See [contract](BACKEND_SPEC.md#task-23--approved-demo-equipment-and-exercise-contract)
and [validation evidence](ROADMAP.md#task-23--local-demo-acceptance-2026-10-31).

### Approved Task 2.2 scope

The user confirmed demo identity via `demo@gmail.com`, `GET /profile`, and
`PATCH /profile`. Editable values are `primary_goal` (`Build muscle`, `Lose fat`,
`General fitness`), `fitness_level` (`Beginner`, `Intermediate`, `Advanced`),
`workout_location` (`Home`, `Gym`), integer `days_per_week` (1–7), and positive
integer `minutes_per_session` within the existing SQL INT range. GET returns
404 for a missing profile. PATCH creates one only with all five fields present;
otherwise it updates supplied fields and preserves the rest. No account creation,
login, or editing of other profile fields is included. See the detailed
[API contract](BACKEND_SPEC.md#task-22--approved-demo-profile-contract).

After Backend Foundation, Phase 3 retains Program Generator (3.1), Exercise
Filtering (3.2), Sets/Reps/Rest Logic with unknown first target_weight=NULL
(3.3), Statistics for estimated 1RM/Volume (3.4), and RPE/RIR Auto-regulation
(3.5). AI supplements generation and explanations; the proposed backend
responsibility is to filter/validate proposals, compute statistics, check
adjustments and persist accepted results. Exact rules/formulas remain open.
The separate Mini E2E checkpoint is Mock User → Gen 1 Day Program → Start
Session → Log 1 Set → Check MySQL; it does not replace adaptation testing.

Phase 4 uses **React + Tailwind**, as specified by the user, for Onboarding,
Dashboard, Program View, Workout Logger and API Integration (4.1–4.5).
Integration is not an extra phase. Phase 5 retains complete user flow,
generation/auto-regulation tests, database validation and mobile UI/UX checks.
Phase 6 retains deployment, demo data and the Beginner → generate → train/log →
adapt storytelling scenario. Detailed rules, UI design, acceptance criteria and
delivery environment require clarification before dependent implementation.
The original signup-to-finish flow in 5.1 needs an explicit identity decision:
current APIs are demo-only, with no signup/login. Restoring the plan does not
silently authorize authentication or schema changes. This update starts no code.

Before implementing recommendation or adaptive behavior, ask the user for the intended rules: exercise selection, volume, frequency, first-load handling, progression, fatigue handling, and stretch treatment. Do not convert seed categories into an invented scoring algorithm.

### AI-assisted workout program design — planned scope (2026-10-25)

The user requested adding AI-assisted analysis of user data and personalized
workout program design to the project plan. This belongs to Workout Logic;
implementation has not started. Gemini is being considered, but no provider,
model, free-tier availability, paid budget, or API contract is approved yet.

The planned flow is: prepare the user's profile and equipment-compatible
exercise catalog, request a structured program proposal from AI, validate the
proposal in the backend, then save an accepted program using the existing
`programs` and `program_exercises` tables. The proposal should describe ordered
training days/exercises, sets, rep ranges, rest targets, and an explanation.
Exact response fields and how explanations are displayed or retained require
agreement; the existing schema does not establish storage for AI explanations.

Input planning starts with the approved profile fields, available equipment,
and eligible catalog metadata. Preferences and workout history are conditional
on their APIs/data being available and their use being agreed. Missing data must
be handled explicitly rather than invented. Additional health or injury inputs
and any related storage/API changes need separate requirements and authorization.

Backend validation must check exercise IDs against the supplied eligible catalog,
user visibility/ownership, equipment compatibility, ordering, numeric ranges,
and the agreed schedule, time-estimation, and training rules. Valid JSON alone
does not establish program suitability. AI must not write directly to the database;
invalid proposals must not become saved programs. Unknown initial target load
remains NULL under the existing schema. Decide user review/confirmation and the
save/regeneration flow before implementing persistence.

Agree training rules and a program-quality/safety evaluation rubric before
acceptance. Plan for malformed or invalid output, quota exhaustion, timeouts,
service unavailability, and bounded retry/cost behavior. Decide fallback behavior
before implementation; no alternative automatic program is assumed. Keep API
keys server-side in local configuration, and agree minimum outbound data and
provider data-use conditions before sending real user data. Initial evaluation
should use synthetic profiles. AI output is not medical clearance or proof of
suitability for users with health limitations.

See [the task breakdown and acceptance planning](ROADMAP.md#ai-assisted-workout-program-design).

## Fixed baseline boundaries

- Preserve all 11 tables and their current fields, nullability, defaults, keys, checks, and relationships.
- Preserve current equipment names, categories, exercise names, rep ranges, fatigue labels, stretch flags, and mappings, including mappings that look unusual.
- Do not add entities, including `progress_analysis`, an exercise/equipment junction table, roles, or authentication tables, without explicit approval.
- An exercise has one required equipment_id in the baseline. Do not reinterpret it as a complete multi-item equipment requirement.
- `target_weight = NULL` supports an unknown first load. `actual_weight = NULL` is allowed. Neither means zero by default.
- `set_logs.program_exercise_id = NULL` supports ad hoc exercises; `workout_sessions.program_id = NULL` supports sessions without an associated program.

## Decisions requiring clarification when relevant

The SQL does not establish a complete vocabulary for fitness_level, primary_goal, workout_location, focus_area, program_type, or status. Task 2.2 now establishes API vocabularies for the first three fields and a demo-only identity/route/error contract as documented above. Production authentication, later-task contracts, time zone handling, duration/distance logging, user-deletion policy for custom exercises, and duplicate-name policy for future custom rows remain undecided. Ask before dependent implementation; keep these unknowns explicit rather than adding schema or inventing product requirements.
