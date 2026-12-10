# Backend specification — Phase 2 planning baseline

Original SQL baseline date: 2026-10-18 (Asia/Bangkok). Current update: Task 2.1 is complete locally from user-run validation: live check passed, unittest OK, and real HTTP/MySQL responses supplied. Task 2.2 demo Profile API is implemented; the user supplied an 18-test OK summary; live GET /profile returned 200 with demo data supplied by the user; Codex verified live PATCH/readback and invalid-value rejection; the user-run seven-check MySQL suite passed with a saved JSON report; Task 2.2 is complete for local demo scope; Task 2.3 is complete for the local demo scope (26 isolated tests and 10 disposable-MySQL checks run by Codex on 2026-10-31); Task 2.4 manual Program API is complete for local demo scope (38 isolated tests and 11 disposable-MySQL checks on 2026-11-04); Task 2.5 Session & Set Log API is implemented and locally tested (51 isolated tests and 18 disposable-MySQL checks on 2026-11-04); complete for local demo scope.

## Current Task 2.1 implementation

Update (2026-10-18): the user authorized Python + FastAPI + SQLAlchemy + MySQL,
using synchronous PyMySQL. Code is implemented in `backend/`. The user installed
dependencies using the root `.venv`, reported `backend.verify_live` passed, and
supplied real Uvicorn HTTP 200 responses for both health routes on 2026-10-18.
The database response was `{"status":"ok","database":"connected"}`. Codex did
not execute Python. The user subsequently reported isolated unittest results `OK`,
covering configuration/failure/cleanup checks. Full test logs were not supplied.
Task 2.1 is complete for local foundation scope; production acceptance is not claimed.

Approved routes: `GET /health` returns 200 `{"status":"ok"}` without querying
MySQL; `GET /health/db` runs `SELECT 1` and returns 200
`{"status":"ok","database":"connected"}` or a sanitized 503
`{"status":"error","database":"unavailable"}`. Missing configuration stops
startup. Valid configuration with unavailable MySQL allows liveness to remain
available. Shutdown disposes the engine; query context managers clean up connections.

Configuration uses the five DB_* names below, `backend/.env`, process-environment
overrides, literal password handling and SQLAlchemy `URL.create`. No schema
creation/seeding or domain APIs are included. Requirements remain unpinned until
installation and validation establish actual resolved versions. See
[setup, contracts and checks](../backend/README.md).

The foundation description above records Task 2.1's original scope. Task 2.2
below adds the demo Profile API; it does not change that prior validation evidence.

## Task 2.2 — Approved demo profile contract

Confirmed by the user on 2026-10-20. Implemented in `backend/profile.py` and
registered by `backend/main.py`. The user supplied the isolated discovery
summary `Ran 18 tests in 0.974s` and `OK`, covering the foundation/profile
suite. No per-test log was supplied; Codex did not execute Python. Real Profile
API GET was subsequently confirmed by user-supplied Swagger HTTP 200 output
with demo profile/user IDs 1/1 and the expected five profile values. Codex then
verified live PATCH/readback (days 4 → 5 → 4, duration remaining 1 and other
returned fields unchanged) and invalid days 8 returning 422 without a data
change. The earlier 60-to-1 duration change was not reproduced and remains
unexplained. The user subsequently requested 60 minutes; Codex updated only
minutes_per_session and verified GET at 4 days/week and 60 minutes/session,
with other returned fields unchanged. The user-run real-MySQL suite then passed
all seven checks, including creation, rollback after injected post-write errors,
and overlapping first creation. Codex reviewed the saved JSON report, including
successful cleanup and unchanged source hashes. Task 2.2 is complete for local
demo scope; no production authentication or outage acceptance is claimed.

- Identity: resolve the existing user by `demo@gmail.com` on every request;
  no hard-coded numeric ID, caller-selected user, account creation, or login.
- `GET /profile`: 200 with the demo profile; 404 if the demo user or profile
  does not exist. It does not create or update data.
- `PATCH /profile`: 200 with the latest profile, including first creation.
  Existing profiles accept a nonempty subset of the five editable fields.
  Missing profiles require all five fields; incomplete creation returns 422
  without a write. Missing demo user returns 404 without creating an account.
- Response fields: `profile_id`, `user_id`, and the five editable fields.
  GET and PATCH responses preserve existing SQL NULLs/legacy text in unchanged
  fields; no password, account metadata, or unrelated profile fields are exposed.
- Other profile fields (gender, birth date, height, stretch flag) cannot be
  edited through this API. Updates preserve them; creation leaves them to
  existing database defaults/NULLs. Unknown body keys, empty bodies, invalid
  values, and explicitly supplied nulls return 422. Omitted keys are unchanged.
- Allowed PATCH values are exact and case-sensitive:

| Field | Accepted value |
| --- | --- |
| `primary_goal` | `Build muscle`, `Lose fat`, `General fitness` |
| `fitness_level` | `Beginner`, `Intermediate`, `Advanced` |
| `workout_location` | `Home`, `Gym` |
| `days_per_week` | JSON integer 1–7 |
| `minutes_per_session` | JSON integer 1–2147483647 (existing signed SQL INT limit) |

Numeric strings, booleans, and fractional numbers are rejected. These allowed
values are approved API rules, not new SQL enums or schema constraints.
Standard validation failures use FastAPI's 422 detail list; incomplete first
creation uses a 422 detail object with `message` and `missing_fields`.
404 responses use `{"detail":"Demo user not found."}` or
`{"detail":"Profile not found."}`. Database failures use sanitized
503 `{"detail":"Database unavailable."}` with no raw driver errors.

PATCH uses a single `engine.begin()` transaction and locks the resolved demo
user with `FOR UPDATE` to serialize requests through this endpoint, including
first creation. Only allowlisted column names enter SQL; all values are bound
parameters. Readback validation happens before commit and success is returned
after commit. Transaction/connection contexts handle rollback and cleanup.
Real MySQL transaction and concurrent first-creation checks passed in the
user-run suite. These checks are implemented in `backend/verify_profile_mysql.py`, a
seven-check disposable MySQL runner. It uses real connections and in-process
HTTP, with an injected application error after actual writes for rollback checks
and two overlapping requests for first-creation checks. No production failure
or network test is implied. The saved user-run report records all seven checks
passed, test database removed, and unchanged source hashes. Codex reviewed the
report but did not execute Python. See [evidence, instructions and cleanup boundaries](../backend/README.md#task-22--disposable-mysql-acceptance-checks).

The isolated tests cover HTTP contracts with fake database results, invalid
values, demo identity, missing records, allowed SQL writes, transaction context
exit on errors, and sanitized query/commit failures. They do not prove real
MySQL persistence, rollback, or locking. See [manual checks](../backend/README.md#task-22--demo-profile-api).

### 2026-12-10 update — body stats, nickname, more levels/goals, weight history

Supersedes the profile rules above where they differ. No schema change.
- `PATCH /profile` also accepts `gender` (`Male`/`Female`), `birth_date`
  (`YYYY-MM-DD`, 1900-01-01..today), `height_cm` (JSON number 50–250) and
  `name` (1–100 chars). The first three are `user_profiles` columns (same
  allowlisted UPDATE/INSERT). `name` is `users.name`, updated by
  `UPDATE users SET name = :name WHERE user_id = :user_id` in the same
  transaction. Creation still requires only the original five fields; the new
  fields may be sent with them but cannot create a profile alone.
- `fitness_level` adds `Novice` and `Expert`; `primary_goal` adds
  `Maintain weight` and `Lose fat and build muscle` (columns are VARCHAR(50)
  without CHECK). The generator treats Novice like Beginner (no Very High
  Fatigue lifts); the two new goals have their own sets/reps/RPE/rest.
- Responses (GET and PATCH) add `name`, `gender`, `birth_date`, `height_cm`
  (DECIMAL as a JSON string). `PROFILE_SELECT` joins `users` for `name`.
- New `GET /body-measurements` (demo user's weigh-ins, newest first) and
  `POST /body-measurements` `{"weight_kg": 20–400}` → 201 `{measurement_id,
  measured_at, weight_kg}`. Insert-only history in the existing
  `body_measurements` table; `measured_at` is the column default
  (`CURRENT_TIMESTAMP`, the MySQL server's local time). One `engine.begin()`
  transaction for INSERT + read-back.
- `stretch_recommendation` stays read-only through this API (the generator
  takes `stretch` per preview request instead).

### 2026-12-10 update — demo login (supersedes "Identity" above)

No schema change. Two accounts (`ajgas`, `ping`) are added by
`python -m backend.seed_users` (INSERT/upsert into `users` only; username in
`users.email`, PBKDF2-SHA256 salted hash in `users.password_hash`).
- `POST /auth/login` `{username, password}` → 200 `{token, user_id, username,
  name}`; wrong password and unknown user both → 401
  `"Invalid username or password."`. Read-only (`SELECT ... WHERE email = :username`).
- `GET /auth/me` → `{user_id, username, name}` of the token's user.
- Every other route except `/health`, `/health/db` and `/docs` requires
  `Authorization: Bearer <token>`. `current_user_id(request, connection, lock=)`
  in `profile.py` replaces `demo_user_id`: it rejects a missing/invalid/expired
  token with 401 `"Please log in."` **before any SQL**, then runs
  `SELECT user_id FROM users WHERE user_id = :user_id` (+ `FOR UPDATE` for
  writes, as before). A token for a deleted user is also 401 (was 404
  "Demo user not found."). All existing `WHERE user_id = :user_id` scoping is
  unchanged, so each account sees only its own rows.
- Token = `<user_id>.<expires>.<HMAC-SHA256 signature>`, 12 h, stateless
  (`backend/auth.py`). Secret from optional `AUTH_SECRET` (env or `backend/.env`),
  else random per process (restart = log in again).
- Unit tests (89) and all four disposable MySQL verify runners pass
  (profile 7, equipment 10, program 11, session 18).

### 2026-12-10 update — delete programs, add/remove program exercises

No schema change; relies on the existing foreign keys.
- `DELETE /programs/{id}?confirm=true` → 204. One statement
  `DELETE FROM programs WHERE program_id=:program_id AND user_id=:user_id`;
  `program_exercises` go by `ON DELETE CASCADE`, while
  `workout_sessions.program_id` and `set_logs.program_exercise_id` become NULL
  (`ON DELETE SET NULL`), so training history stays. 0 rows → 404. Missing
  `confirm=true` → 422 before any SQL.
- `POST /programs/{id}/exercises` `{exercise_id, day_order, target_sets,
  rep_min, rep_max, target_weight?, target_rpe?, target_rest_seconds?}` (no
  `exercise_order`) → 201 ProgramDetail. In one transaction: lock the user and
  the program (`FOR UPDATE`, 404 if not the user's), the same availability
  check as `POST /programs` (shared `check_available`, 422), then
  `exercise_order = COALESCE(MAX(exercise_order),0)+1` for that day and INSERT.
- `DELETE /programs/{id}/exercises/{program_exercise_id}` → 200 ProgramDetail;
  404 if the item is not in that program; 409 if it is the program's last
  exercise (same at-least-one rule as creation). Logged sets keep
  `exercise_id`; their `program_exercise_id` becomes NULL.
- Saved prescriptions are still not edited in place (remove + add instead).
- 94 unit tests pass; a live run on the local DB confirmed CASCADE/SET NULL
  behaviour and cleaned up its rows.

### 2026-12-10 update — generator sets/reps by level and training days

Rules set by person 1. `generator.prescription(level, training_days)`:
- Beginner/Novice (levels 1–2): 3 sets × 8–10 reps, `target_rpe` 8.
- Intermediate/Advanced/Expert (levels 3–5): 6–8 reps to failure
  (`target_rpe` 10); 2 sets if the program has 3+ days, 3 sets if 1–2 days.
- `training_days` is the number of days in the generated program (custom days
  count), not `days_per_week`.
- `primary_goal` now decides only `target_rest_seconds` (`REST_SECONDS`, same
  values as before: 180/120/90/120/150). It replaces `PRESCRIPTIONS`.
- Starting `target_weight` from records uses the new rep_max/RPE. No API,
  schema or SQL change.

### 2026-12-10 update — weight suggestions

`GET /programs/{id}/suggestions` (`backend/suggestions.py`), read-only on
`connect()`: `read_program` (404 if not the user's), then one SELECT on
`set_logs JOIN workout_sessions` for the program's exercise IDs. A correlated
subquery (`ORDER BY session_date DESC, start_time DESC, session_id DESC
LIMIT 1`) keeps only each exercise's most recent finished session
(`end_time IS NOT NULL`) with a weighted set (`actual_weight > 0`). The
heaviest load, the fewest reps at it and the highest RPE at it go to
`suggest()`: RPE 10 and reps < rep_min → −10% if reps < 5, else −5%; reps >
rep_max and RPE ≥ 2 under target → +10%; reps > rep_max or RPE under target →
+5%; otherwise keep. Rounded down to 0.5 kg, at least 0.5 kg change, capped at
999.5. Exercises without weighted history are omitted. No schema change.

### 2026-12-10 update — first-session loads for levels 1-2

`PROFILE_SQL` in `generate_api.py` also reads `gender`, `birth_date`,
`height_cm`, and the latest `body_measurements.weight_kg` through a correlated
subquery. It is still one SELECT. `ELIGIBLE_SQL` also returns `equipment_id`.

`generator.starting_weight()` fills `target_weight` for Beginner/Novice
exercises that have no record:
1. Effective body weight: full weight up to BMI 25, plus 25% of the rest.
2. Multiply by the beginner male 1RM ratio for the muscle group and mechanics.
3. Multiply by the equipment factor: dumbbell or kettlebell 0.4 per hand,
   cable 0.8, Smith 0.9, barbell or machine 1.0.
4. Multiply by sex: female, or gender not set, 0.6 for the upper body and 0.75
   for legs.
5. Multiply by age: under 18 0.8, 30–39 0.95, 40–49 0.9, 50–59 0.8, 60+ 0.7.
6. Convert to the target reps/RPE with Epley, then multiply by 0.85.
7. Round down: 1 kg for dumbbells, 2 kg for kettlebells, 2.5 kg otherwise.
8. Below the empty bar (barbell or trap bar 20 kg, EZ bar 10 kg): None.
   Other equipment starts at its smallest load.

Core, Full Body, bodyweight and band exercises get None. Records still win,
and levels 3-5 are unchanged. After the first logged session,
`/suggestions` takes over. No schema change.

### 2026-12-10 update — exercise preferences (supersedes "Preferences API not implemented")

`backend/preferences.py` on the existing `user_exercise_preferences` table:
`GET /preferences` (JOIN exercises, only exercises visible to the user);
`PUT /preferences/{exercise_id}` with `{"preference_type": "favorite"|"excluded"}`
checks the exercise is visible (404 otherwise), then one
`INSERT ... ON DUPLICATE KEY UPDATE` on the UNIQUE (user_id, exercise_id) key,
so it inserts or switches the value; `DELETE /preferences/{exercise_id}` → 204,
also when nothing was stored. Generator: `ELIGIBLE_SQL` already skipped
`excluded`; it now also returns `is_favorite` (an `EXISTS` subquery), and
`pick_day` sorts favorites right after "used less in this program", before
records and compounds. No schema change.

The sections labeled original or proposed below preserve the earlier planning
baseline; the current updates supersede them for Tasks 2.1–2.3.

## Task 2.3 — Approved demo equipment and exercise contract

Confirmed and implemented on 2026-10-31 in `backend/equipment.py`. Use the
existing demo lookup helper and transaction conventions; no caller-selected
identity, login, account creation, schema or seed changes.

| Route | Successful response (200) |
| --- | --- |
| `GET /equipment` | All equipment; does not require a demo user |
| `GET /user-equipment` | All equipment selected by the demo user |
| `PATCH /user-equipment` | Complete selection after applying only the supplied additions/removals |
| `GET /exercises` | All system exercises (NULL creator) and demo-owned exercises |
| `GET /exercises/eligible` | Visible exercises whose equipment is explicitly selected |

Responses are JSON arrays, ordered by equipment_id or exercise_id ascending,
without pagination or extra query filters. Equipment rows expose `equipment_id`,
`equipment_name`, nullable `category`. Exercise rows expose `exercise_id`,
`exercise_name`, `muscle_group`, `mechanics`, `sfr_category`, `optimal_rep_min`,
`optimal_rep_max`, `is_stretch`, `equipment_id`, `created_by_user_id`; SQL NULLs
are retained and existing vocabularies are not rewritten. `is_stretch` is boolean
or null. No account data or preference data is included.

PATCH body has only `add_equipment_ids` and `remove_equipment_ids`. Each is an
array of strict positive JSON integers up to 2147483647; an omitted list means
no operation. At least one ID is required across the two lists. Explicit null,
unknown keys, repeated IDs within a list, IDs in both lists, booleans, numeric
strings and floats return 422 before database access. Unknown catalog IDs in
either operation return 422 with `detail: {message: "Unknown equipment IDs.",
equipment_ids: [...]}` before any write. Existing additions and valid-but-absent
removals are successful no-ops. Unmentioned selections retain their link rows.

All user-specific routes return 404 `{"detail":"Demo user not found."}` when
the demo user is absent. An existing user needs no profile to use these routes.
Empty catalogs/selections return `[]`. Bodyweight has no implicit selection.
Eligibility does not apply favorite/excluded, profile, stretch or training rules;
it is equipment compatibility and visibility only. No custom exercise writes,
PUT replacement, preferences, program generation or AI integration is included.

PATCH uses `engine.begin()`, locks the demo user first, then validates and locks
requested catalog rows in ascending ID order. A locking read obtains current
links; DELETE targets only selected removal IDs and INSERT targets only missing
additions for that user. Readback is validated before commit; success returns
after commit. Errors unwind the whole transaction. SQLAlchemy failures return
sanitized 503 `{"detail":"Database unavailable."}`. Locking serializes requests
through this endpoint; external database writers must coordinate separately.

Validation: Codex directly ran 26 isolated backend tests (8 new equipment tests)
and 10 checks against MySQL 8.0.46 in an owned four-table fixture database.
All passed, including visibility, multi-item deltas, preservation of unmentioned
links/other users, empty selections, invalid IDs, idempotency, injected failures
after real DELETE/INSERT, and overlapping requests. Fixture cleanup and compared
source schema/seed/profile/equipment preservation passed. These are in-process
HTTP checks, without new network/browser/production acceptance. See
[instructions](../backend/README.md#task-23--demo-equipment-and-exercise-api).

## Original implementation status and origin

There is no accepted backend implementation in this baseline. Phase 2 restarts from zero after documentation is complete. The referenced discussion proposes **Python + FastAPI + SQLAlchemy + MySQL**. These are planned technologies; the SQL proves the database structure, not an installed Python environment, framework version, driver, API, or connection configuration.

No HTTP routes, request/response schemas, authentication policy, dependency versions, or deployment commands are finalized by the uploaded SQL. Do not claim a route works or supply a fictitious backend startup command. Ask for missing details when authorizing the relevant implementation task.

## Task boundaries

Task 2.5 update (2026-11-04): the user confirmed live/retrospective
entry, editing saved results and whole-session deletion with confirmation. The
[approved contract](superpowers/specs/2026-11-04-session-set-log-api-design.md)
defines shared incremental/batch session operations against the existing schema.
The user approved the detailed routes/product rules on 2026-11-04; the
[implementation plan](superpowers/plans/2026-11-04-session-set-log-api.md) is ready.
Implemented all eight routes in sessions.py with strict session_models.py inputs.
POST accepts an optional initial sets batch; later append and header/set PATCH
preserve omitted values. Ownership/association and per-exercise position checks
run under the demo-user lock. Edits remain possible after end_time; equipment
changes do not block retrospective history. Result-only edits preserve legacy
references; new reference writes recheck program ownership and exercise visibility.
DELETE of one set preserves siblings; session DELETE requires literal confirm=true
and permanently cascades its sets, preserving the program. The future frontend
must supply the actual confirmation dialog.

New actual_weight uses kg; unknown stays null. New datetimes are explicit local
Asia/Bangkok values with seconds and no offsets. Exact DECIMAL numbers are parsed
on POST/PATCH; responses use strings/null. Detail is one owner-scoped LEFT JOIN
ordered by set_log_id; list order is session_date DESC, session_id DESC. Invalid
input/references return 422, occupied positions 409, missing/other-owner resources
generic 404 and SQL errors sanitized 503. Writes commit atomically after readback
(DELETE validates ownership/targets before the atomic deletion).

Full isolated suite: 51 passed. Disposable MySQL suite: 18 passed on MySQL 8.0.46,
including rollback after real writes/cascade and coordinated races. Fixture cleanup
and all 11 source table/schema hashes matched. Complete for local demo scope; no network,
browser, actual outage/failed-commit or production acceptance.

Task 2.4 update (2026-11-04): implemented manual creation and list/detail reads
for the existing demo identity, with target_weight in kg for new submissions.
Generation and edit/delete operations are deferred. The
[approved contract](superpowers/specs/2026-11-04-program-api-design.md) gives exact
request fields, ranges, null/default rules and responses. POST /programs returns
201 with committed detail; GET /programs returns headers descending by program_id;
GET /programs/{program_id} returns detail ordered by day/exercise positions.
Body unknown keys and invalid values return 422; missing/other-owner program
returns the same 404; database errors use sanitized 503. New programs need at
least one visible exercise with explicitly selected equipment. Gapped positions
and repeated exercises at different positions are allowed. Saved programs remain
readable after equipment removal. Reads do not include exercise names; match IDs
against /exercises when needed. New kg values do not establish legacy load units.

Request decimal fields accept JSON numbers and reject numeric strings, booleans,
nonfinite or out-of-precision tokens before SQL; response decimals are strings.
Omitted status uses ACTIVE, explicit null stays null, and no enum is invented.
All writes are atomic; demo-user locking coordinates with equipment PATCH.
Readback uses a single LEFT JOIN and validates before commit; success follows
commit. List/detail reads preserve legacy and empty programs faithfully.

Validation: full isolated suite passed 38 tests, including 12 program tests;
11 synthetic-fixture real-MySQL/in-process HTTP checks passed on MySQL 8.0.46.
Fixture cleanup and source preservation across all 11 tables/schema passed.
No network/browser, real server outage/failed-commit or production acceptance.
See [usage and runner](../backend/README.md#task-24--manual-demo-program-api).

| Task | Planned responsibility | Status |
| --- | --- | --- |
| 2.1 | Clean FastAPI setup and database configuration/connection lifecycle | Complete locally: user-reported unittest OK/live check pass, supplied HTTP/MySQL success |
| 2.2 | Demo Profile API using users and user_profiles | Implemented; isolated suite passed (18 tests, user-supplied summary); live GET /profile 200 confirmed from user-supplied output; live PATCH/readback and invalid-value rejection verified by Codex; seven real-MySQL checks passed (saved user-run report); Task 2.2 complete for local demo scope |
| 2.3 | Equipment/exercise API using the current catalog and user selections | Complete for local demo scope; 26 isolated tests and 10 disposable-MySQL checks passed directly on 2026-10-31 |
| 2.4 | Manual program creation/list/detail using programs and program_exercises | Complete for local demo scope; 38 isolated tests and 11 disposable-MySQL checks |
| 2.5 | Session/set-log API using workout_sessions and set_logs | Implemented and locally tested; complete for local demo scope; 51 isolated tests and 18 MySQL checks |

These responsibilities follow the planning outline in the referenced discussion. Detailed operations, paths, and acceptance examples still require task-level agreement. Body measurements, exercise preferences, and custom exercise writes must use existing tables if requested; their precise API scope is not silently added to this outline.

## Planned AI integration boundary

Plan alignment (2026-11-05): preserve the original six phases and 26 tasks.
AI generation belongs to Task 3.1, filtering/Preferences to 3.2, and parameter
rules with unknown first target_weight=NULL to 3.3. Tasks 3.4 (estimated
1RM/Volume) and 3.5 (RPE/RIR Auto-regulation) remain required and unstarted;
their formulas, missing-data rules, adjustment limits and persistence/API
contracts require agreement. The proposed division keeps calculations and
constraint enforcement in the backend; AI may propose or explain within the
agreed rules. No RPE/RIR conversion or progression formula is implied.
Preferences storage exists, but its API is not implemented. Program edit/delete
is not implemented by Task 2.4; adjustment storage must be explicitly designed.

The Mini E2E backend checkpoint remains Mock User → Gen 1 Day Program → Start
Session → Log 1 Set → Check MySQL. Phase 4 is React + Tailwind, with API
Integration in Task 4.5. WL-AI-1–7 are supporting checklist references mapped
to the original tasks in [ROADMAP.md](ROADMAP.md#ai-assisted-workout-program-design),
not replacement tasks or extra phases. Current demo identity and all existing
API contracts remain unchanged; no Phase 3 endpoint is authorized by this update.

Planning update (2026-10-25): Workout Logic includes AI-assisted user-data
analysis and program design. See [the AI work plan](ROADMAP.md#ai-assisted-workout-program-design).
Gemini is a candidate; provider/model and detailed contracts remain undecided.
No AI integration or generation endpoint is implemented by this update.

Task 2.3 supplies catalog/user-equipment/candidate APIs. Task 2.4 now supplies
manual program persistence/reads; automatic generation and edit/delete remain
outside its accepted scope. The following provider integration remains planned.
The AI service will prepare inputs from authorized user data and eligible
catalog rows, request a structured proposal, and pass it through backend
validation before saving via agreed program operations. Exact methods/paths,
payloads, error responses, user review/save flow, retries, and fallback behavior
must be agreed before coding. The current demo Profile API contract is unchanged.

Validate IDs, user visibility, equipment compatibility, ordering, numeric ranges,
and agreed schedule/time/training rules independently of the model. Preserve
unknown first load as NULL and make program writes atomic. The model must not
execute SQL or save unvalidated results. Explanation display/storage requires
an explicit design; no new schema fields are authorized by this plan.

Keep provider keys server-side in local configuration; add placeholder setup
instructions only when the configuration contract is agreed. Decide minimum
outbound data, provider data-use conditions, budget/quota, bounded retries, and
handling of invalid output/timeouts/unavailability before real user-data use.
Use synthetic inputs for initial evaluation and record mocked, actual-provider,
HTTP, and database checks separately. All AI tasks remain Not started;
Task 2.4 manual program persistence does not establish AI integration acceptance.

## Suggested organization for review when Task 2.1 begins

The following is a proposed layout, not a list of existing files or completed work:

```text
backend/
  main.py          # application entry point
  database.py      # configuration, engine/session lifecycle
  .env.example    # placeholder connection configuration
  requirements.txt
  tests/          # relevant checks as implementation is added
```

Add ORM models, request/response schemas, routes, and service modules only as authorized tasks require them. Folder naming, package layout, database driver, sync/async approach, Python version, and dependency versions should be settled before dependent setup work. Do not generate models for entities outside the 11-table baseline.

## Configuration contract to confirm

The prior discussion uses DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME. Confirm these names and the real local connection settings when implementing Task 2.1. DB_NAME must address the existing `smart_workout_planner` baseline; host, port, username, and password are environment-specific. Do not assume root access or share actual secrets.

The future .env.example should contain placeholders and no credentials. Keep .env out of version control. Construct connection configuration without exposing or corrupting passwords containing special characters. Missing configuration and unavailable MySQL should produce clear errors without leaking secrets. Do not import the destructive SQL as part of initialization.

## Database integration requirements

Read DATABASE.md and DATA_DICTIONARY.md, then map the existing schema faithfully. Preserve all primary/foreign keys, unique constraints, DECIMAL precision/scale, NULL semantics, and server defaults. Do not use ORM model creation or migrations to replace the final SQL without explicit authorization. Seed IDs are not fixed API constants.

Use explicit session cleanup and rollback on failure. Keep related writes atomic. Query the existing equipment/exercise masters rather than maintaining a second hard-coded master list. Count checks such as 301 apply to the supplied pristine seed, not to every future production database.

## Rules for future operations

| Operation area | Required behavior / limit |
| --- | --- |
| Profiles | Respect optional fields; positive height and minutes; days_per_week 1–7; do not invent a full enum list from the demo |
| Body measurements | Positive required weight_kg; preserve measurement history if this API is authorized |
| User equipment | Unique user/equipment pairs; Bodyweight is an explicit equipment row in the demo, not an implicit universal selection |
| Exercise candidates | Match selected equipment; include NULL creator or current-user creator; do not equate candidates with recommendations |
| Preferences | Only favorite/excluded; unique user/exercise pair; Task 1.5 candidates currently do not apply exclusions |
| Programs | Validate date order and owner; preserve optional first target_weight; positive day/exercise order, sets and rep ranges |
| Sessions | Validate user and optional program ownership; ordered start/end datetimes; permit NULL program_id |
| Set logs | Validate session ownership; if planned, match exercise and program association; permit NULL planned link; nonnegative actual_reps, load/rest/RIR; RPE 1–10 |

Authentication and authorization remain undecided; these validation requirements do not themselves define how the current user is authenticated. Do not expose production user-data operations until that contract is established.

## Decisions the SQL cannot supply

- Exact API methods, paths, payloads, response shape, pagination, error format, and partial-update semantics.
- Identity/authentication, account lifecycle, and custom-exercise deletion/provenance policy.
- Full allowed vocabularies for profile/program fields and units for target_weight/actual_weight.
- Time zone handling for naive DATE/DATETIME fields and conventions for duration/distance exercises represented with rep ranges 1–1.
- Generation, exclusion/favorite ranking, stretch-selection, fatigue, and adaptive load/progression rules.

Ask before implementing behavior that depends on these choices. A schema gap is not permission to add a column or table.

## Validation expectations once implementation is authorized

Task 2.1 should establish application startup, clear missing-config behavior, actual database connectivity, safe connection cleanup, and evidence that initialization leaves schema and seed untouched. Later tasks need validation and ownership tests, nullable/ad hoc scenarios, atomic failure handling, and API contract checks appropriate to their changes. None of these checks have been run or passed as part of this documentation baseline.
