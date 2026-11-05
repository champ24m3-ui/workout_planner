# Backend — Foundation, demo Profile, Equipment, Exercise and Program APIs

Implemented: synchronous FastAPI + SQLAlchemy + PyMySQL, local configuration,
liveness/readiness endpoints, connection disposal at shutdown, and the Task 2.2
demo Profile API, Task 2.3 equipment/exercise APIs and Task 2.4 manual Program API. No ORM models, schema initialization, migrations, or seeding
are included. Task 2.1 is locally accepted; Task 2.2 isolated suite passed (18 tests, user-supplied summary); live GET /profile returned 200 with demo data supplied by the user; Codex verified live PATCH/readback and invalid-value rejection; the user-run seven-check MySQL suite passed with a saved JSON report; Task 2.2 is complete for local demo scope.

Task 2.3 is complete for local demo scope as of 2026-10-31: Codex directly ran
26 isolated backend tests and 10 disposable real-MySQL checks, all passing.
Details below distinguish these new in-process results from historical evidence.

## Task 2.1 verification evidence and limits

On 2026-10-18 the user reported successful installation through VS Code CMD in the
existing root `.venv` and a successful `backend.verify_live` result. The complete
JSON was not supplied; its overall pass flag was reported by the user.

The user then supplied these actual curl responses from Uvicorn on loopback:

| Route | Supplied HTTP status | Supplied body |
| --- | --- | --- |
| `/health` | 200 OK | `{"status":"ok"}` |
| `/health/db` | 200 OK | `{"status":"ok","database":"connected"}` |

Response timestamps were 2026-10-18 15:23:46 and 15:24:13 GMT respectively.
These demonstrate successful real HTTP and MySQL connectivity on the user's
machine. Codex did not execute Python because of its environment access limit.
The user subsequently reported that `python -m unittest discover -s backend/tests -v`
returned `OK`. This covers isolated missing-config, failure-response, special-character
password and cleanup checks; it is user-reported, with no full test log supplied.
Task 2.1 is complete for local foundation scope. SQL T01–T14 passing is also
user-reported and was not independently repeated by this task.

## Setup in PowerShell

For a new clone on a teammate's computer, first follow
[TEAM_SETUP.md](../docs/TEAM_SETUP.md) to create that machine's environment,
prepare its own MySQL database, and create its local `.env`. The existing-environment
instructions below apply when a root `.venv` already exists. Dependencies remain
unpinned; this handoff does not establish a validated environment on another machine.

Run from the project root through VS Code CMD or PowerShell, using the existing
root virtual environment. There is no need to recreate it or reinstall Python.

```powershell
.\.venv\Scripts\python.exe --version
# Use the existing virtual environment at the project root; do not recreate it.
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
```

Requirements are deliberately not pinned to unverified versions. After successful
installation and checks, record the resolved versions before claiming a validated
dependency baseline. `PyMySQL[rsa]` includes support for MySQL SHA-2 authentication.

The existing `backend/.env` is preserved. Fill in all five DB_* keys shown in
`.env.example`. An explicitly empty password is supported if that is how the
local database account is configured. The other fields must be nonempty; port
must be an integer between 1 and 65535. Use the existing baseline database.

The file is loaded relative to the backend code, with UTF-8 BOM support. Process
environment variables override file values. `${...}` expansion is disabled to
preserve literal passwords. Follow python-dotenv quoting rules for special
characters; keep the file local and never include it in screenshots or reports.

## Check and run

```powershell
# Isolated tests: fake connections; does not prove MySQL connectivity.
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v

# Real MySQL, in-process HTTP; read-only schema and seed comparison.
.\.venv\Scripts\python.exe -m backend.verify_live

# Actual HTTP server, loopback only. Stop with Ctrl+C.
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

From a second PowerShell window:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
Invoke-RestMethod http://127.0.0.1:8000/health/db
```

Swagger UI: <http://127.0.0.1:8000/docs>.

| Request | Successful response | Failure behavior |
| --- | --- | --- |
| `GET /health` | 200 `{"status":"ok"}` | Does not query MySQL |
| `GET /health/db` | 200 `{"status":"ok","database":"connected"}` | 503 `{"status":"error","database":"unavailable"}` |

Missing/invalid configuration stops startup with field names only. With valid
configuration but unavailable MySQL, the app starts and liveness remains available;
the database endpoint returns 503. Engine connections are lazy. Each DB check
uses a context manager that returns its connection to the pool and rolls back its
read transaction; shutdown disposes the pool. All synchronous DB work is handled
outside the async event loop. Connection, read, write, and pool waits are bounded.

`verify_live` compares SHOW CREATE TABLE output and hashed equipment/exercise rows
before and after health requests. It prints no row contents. Concurrent database
changes can make comparison fail. It does not validate all database constraints,
all user data, Task 1.5 results, or a real HTTP network connection.

Implementation references: [FastAPI lifespan](https://fastapi.tiangolo.com/advanced/events/),
[SQLAlchemy engine configuration](https://docs.sqlalchemy.org/en/20/core/engines.html),
[python-dotenv](https://bbc2.github.io/python-dotenv/).

## Task 2.3 — Demo Equipment and Exercise API

Use the same server and local demo identity as the Profile API. No profile is
required for equipment selection. Read the real equipment IDs first; numbers
in examples are illustrative and are not seed constants.

| Route | Result |
| --- | --- |
| `GET /equipment` | All equipment rows |
| `GET /user-equipment` | Current demo user's selected equipment |
| `PATCH /user-equipment` | Apply additions/removals atomically; return complete latest selection |
| `GET /exercises` | System and demo-owned exercises |
| `GET /exercises/eligible` | Visible exercises compatible with explicitly selected equipment |

All successful responses are 200 JSON arrays ordered by ID ascending. See
[response fields and detailed validation](../docs/BACKEND_SPEC.md#task-23--approved-demo-equipment-and-exercise-contract).

Example PATCH body:

```json
{
  "add_equipment_ids": [31, 45],
  "remove_equipment_ids": [23]
}
```

Only those links change; unmentioned equipment stays selected. Either list may
be omitted or empty, but at least one ID across both lists is required. Existing
additions and absent removals succeed without duplicate links. IDs must be
strict positive integers within SQL INT range. Duplicate IDs within a list,
overlap between lists, unknown catalog IDs, nulls and extra body fields return
422 without a partial write. Missing demo user returns 404; database failures
return sanitized 503. Removing a selection changes only `user_equipment` links,
not master equipment, exercises, programs or history. Bodyweight must be selected
explicitly; removing all selected IDs yields `[]` for eligible exercises.
Exercise reads do not apply preferences, goals, stretch rules or AI ranking.

After restarting Uvicorn to load the new routes, read-only examples:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/equipment
Invoke-RestMethod http://127.0.0.1:8000/user-equipment
Invoke-RestMethod http://127.0.0.1:8000/exercises/eligible
```

Use Swagger at `/docs` for an intentional PATCH with actual catalog IDs.
No PUT replacement or custom-exercise/preference write endpoints are included.

### Task 2.3 validation and disposable MySQL checks

From the repository root, using the existing environment:

```powershell
# Fake-database HTTP and regression checks; no real MySQL writes.
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v

# Creates a random-name fixture DB and drops only that owned DB after testing.
.\.venv\Scripts\python.exe -m backend.verify_equipment_mysql
```

The second command needs CREATE/DROP database privileges. It reads source schema,
seed, demo profile and all user-equipment links for hash comparison. It extracts
only the exact users/equipment/user_equipment/exercises CREATE TABLE statements
into a newly created `swp_equipment_test_<random hex>` database, checks InnoDB,
and uses synthetic fixture data. It does not execute the baseline DROP/USE/seed
script, change `.env`, or write the configured source database. Avoid concurrent
source data edits while comparing hashes. If cleanup fails, the JSON report
identifies the owned fixture database to remove; never substitute the source DB.

Direct results on 2026-10-31: 26 isolated tests passed (8 new equipment tests),
then all 10 disposable-MySQL checks passed on MySQL 8.0.46. The latter covers
nullable catalogs, visibility, eligibility, multi-item deltas, unmentioned/other
user preservation, idempotency, invalid input, empty selections, missing user,
rollback after real DELETE/INSERT execution, and two overlapping delta requests.
Report: `test-results/swp_equipment_test_1959c48d65e44e24a4220272271d68e7.json`
(local/ignored). It records `passed: true`, `tests_run: 10`, no failures/errors,
`test_database_removed: true`, and
`source_schema_seed_profile_and_equipment_unchanged: true`.

These tests use in-process HTTP; no new Uvicorn/network, browser, production
authentication, real server outage or failed-commit acceptance is claimed.
They validate synthetic fixtures, not a fresh import of all 301 seed exercises.

## Task 2.2 — Demo Profile API

Implemented `GET /profile` and `PATCH /profile` using the existing demo user
found by email `demo@gmail.com`. This is local demo mode without authentication.
Run Uvicorn on loopback as above. The server selects the demo user; body keys
such as `user_id` are rejected. Query parameters do not select another user.

Both routes return `profile_id`, `user_id`, `fitness_level`, `primary_goal`,
`workout_location`, `days_per_week`, and `minutes_per_session`.
PATCH accepts the five editable fields only. Omitted fields are preserved;
nulls, unknown keys, an empty object, invalid enums, numeric strings, booleans,
and fractional numeric values return 422. GET preserves existing NULLs/legacy
text. See [complete contract and allowed values](../docs/BACKEND_SPEC.md#task-22--approved-demo-profile-contract).

GET returns 404 if the demo user/profile is absent. PATCH returns 404 for a
missing demo user. If the user exists but has no profile, PATCH requires all
five editable fields and returns 422 if any are missing; otherwise it creates
the profile and returns 200. No account is automatically created. Database
errors return generic 503 responses. Other profile fields are preserved on
update and use database defaults/NULLs on creation.

The isolated suite is in `tests/test_profile.py`; run the existing discovery
command from the project root. After Codex's interpreter attempt failed with
`Access is denied`, the user supplied `Ran 18 tests in 0.974s` and `OK` for
the isolated discovery suite (7 foundation tests and 11 profile tests).
No per-test log was supplied; Codex did not execute the suite. The user also
supplied Swagger `GET /profile` HTTP 200 with profile/user IDs 1/1, Beginner,
Build muscle, Home, 3 days/week, and 60 minutes/session, confirming the local
live read path. Codex subsequently verified live days-only PATCH/readback
4 → 5 → 4, duration remaining 1, and rejection of days 8 with 422 and unchanged
returned data. The earlier duration change from 60 to 1 was not reproduced;
the user subsequently confirmed 60 minutes. Codex PATCHed only
minutes_per_session and verified GET at 4 days/week and 60 minutes/session,
with other returned fields unchanged. The user subsequently ran the disposable
MySQL suite: all seven checks passed, including creation, fault-injected rollback,
and concurrent first creation. Codex reviewed the saved JSON result. Task 2.2
is complete for local demo scope.
The read-only `backend.verify_live`
command checks health/schema/seed only; it does not test profile routes.

After starting Uvicorn, read the demo profile in a second PowerShell window:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/profile
```

Example partial update (writes the demo's `days_per_week`):

```powershell
Invoke-RestMethod http://127.0.0.1:8000/profile -Method Patch `
  -ContentType 'application/json' -Body '{"days_per_week":3}'
Invoke-RestMethod http://127.0.0.1:8000/profile
```

Confirm the response and subsequent GET show the saved value while other
fields remain unchanged. Also check an invalid value, such as 8 days, returns
422 and leaves the profile unchanged. To test missing-user/profile creation,
rollback, and concurrent first creation, use a separately prepared isolated
database fixture; do not delete the existing demo profile or reset the baseline.
Complete first-creation payload:

```json
{
  "fitness_level": "Beginner",
  "primary_goal": "Build muscle",
  "workout_location": "Home",
  "days_per_week": 3,
  "minutes_per_session": 60
}
```

Implementation references: [Pydantic validators](https://docs.pydantic.dev/latest/concepts/validators/)
and [SQLAlchemy transaction contexts](https://docs.sqlalchemy.org/en/20/core/connections.html#connect-and-begin-once-from-the-engine).

## Task 2.2 — Disposable MySQL acceptance checks

Run from the project root in VS Code CMD (the existing Uvicorn server can stay
running; this command uses a separate in-process app and database):

```bat
.venv\Scripts\python.exe -m backend.verify_profile_mysql
```

This command uses the existing local configuration without printing credentials.
The MySQL account must be able to CREATE/DROP a temporary database. It creates a
unique `swp_profile_test_<random>` database, loads only the exact `users` and
`user_profiles` CREATE TABLE definitions from the baseline SQL, requires InnoDB,
and inserts synthetic fixtures. It never executes the baseline DROP DATABASE,
imports the master seed, or edits the configured database. Its cleanup drops
only the unique database successfully created by this invocation. If cleanup
fails, the report identifies that disposable name for manual cleanup.

Seven checks cover missing demo user, missing profile/incomplete/complete creation,
partial updates preserving hidden fields and another user's profile, rollback
of real INSERT and UPDATE operations after injected application failures,
invalid-write preservation, and overlapping first-creation requests. The
concurrency check coordinates two request threads so the second attempts its
user-row lock while the first holds it. Both must succeed with one profile row.
The rollback checks simulate application failure after SQL execution; they do
not simulate a real server outage or failed commit.

The command compares hashes of the configured database's schema, equipment,
exercises, and demo profile before/after. It emits sanitized JSON and saves a
report under `backend/test-results/` (ignored by Git). Expected overall success:
`passed: true`, `tests_run: 7`, `test_database_removed: true`, and
`source_schema_seed_and_demo_unchanged: true`. Avoid concurrent edits to source
seed/profile data during this snapshot comparison.

Status: user-run suite passed all seven checks. Codex reviewed the matching
saved report `test-results/swp_profile_test_36c3f3b5752b4878ab6f52491e5b0705.json`:
`passed: true`, `test_checks_passed: true`, no failed/error tests,
`test_database_removed: true`, and `source_schema_seed_and_demo_unchanged: true`.
Codex did not execute Python. These are real-MySQL, in-process HTTP checks;
the existing separate live HTTP evidence covers GET/PATCH/readback and invalid
input. Task 2.2 is accepted for local demo scope, without production authentication,
real server outage/commit-failure testing, or full application acceptance.

References: [SQLAlchemy cursor events](https://docs.sqlalchemy.org/en/20/core/events.html#sqlalchemy.events.ConnectionEvents.after_cursor_execute)
and [MySQL locking reads](https://dev.mysql.com/doc/refman/8.0/en/innodb-locking-reads.html).
## Task 2.4 — Manual demo Program API

Implemented on 2026-11-04 for the existing demo@gmail.com identity:

| Route | Success |
| --- | --- |
| POST /programs | 201, complete saved header and prescriptions |
| GET /programs | 200, owned headers descending by program_id; [] when empty |
| GET /programs/{program_id} | 200, owned header and prescriptions ordered by day/exercise |

No edit/delete or automatic generation is included. Read the
[approved field contract](../docs/superpowers/specs/2026-11-04-program-api-design.md)
for complete ranges, defaults and null rules. New load values use kg; unknown
load is null. Legacy rows' load units are not established by this API.
Decimal request values must be JSON numbers, while response decimal values
are exact strings such as "10.25" and "7.5". Do not send numeric strings.

First use GET /exercises/eligible to obtain a real eligible exercise_id, then
replace 101 in this example (101 is an example, not a seed-ID guarantee):

```json
{
  "program_name": "Home program",
  "exercises": [
    {
      "exercise_id": 101,
      "day_order": 1,
      "exercise_order": 1,
      "target_sets": 3,
      "rep_min": 8,
      "rep_max": 12,
      "target_weight": null,
      "target_rpe": 7.5,
      "target_rest_seconds": 90
    }
  ]
}
```

Use the existing server/Swagger instructions in this file to submit this JSON. The
whole program is committed together, or rolled back on failure. Every requested
exercise must be system/demo-owned and compatible with explicitly selected
equipment at creation. Bodyweight is explicit. Equipment changes later do not
rewrite saved programs. Reads return exercise IDs and prescriptions; use
/exercises to match current visible names if needed.

Dates use YYYY-MM-DD within 1000-01-01 through 9999-12-31. Orders/sets/reps are
positive strict integers; duplicate day/exercise positions are rejected, gaps
and repeated exercise IDs at different positions are allowed. Omitted status
uses ACTIVE, explicit null stays null. Names may repeat. Every POST creates a
new program; there is no retry deduplication guarantee. The API checks data and
equipment, not training quality, schedule, volume or duration recommendations.

Invalid requests return 422, missing demo user/program returns 404, and another
user's program gets the same generic program 404. SQL errors return sanitized
503. List/detail do not require a profile; existing empty/nullable programs are
read faithfully.

Verification from repository root, using the existing .venv:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
.\.venv\Scripts\python.exe -m backend.verify_program_mysql
```

The second command requires CREATE/DROP DATABASE privileges. It creates only an
owned random-name swp_program_test_ fixture, extracts six unchanged CREATE TABLE
definitions, requires InnoDB, and seeds synthetic data. It never runs the reset
SQL or writes source data. It removes its own fixture and hashes all 11 source
tables/schema before/after; cleanup or source mismatch fails acceptance.

Codex ran 38 isolated tests (12 new program tests) and 11 real-MySQL checks on
MySQL 8.0.46; all passed. MySQL checks include exact decimals/nulls, visibility,
owner scoping, ordering/dates, saved reads after equipment removal, rollback
after real header/child inserts with injected errors, concurrent creates and
creation/removal in both orders. Saved local report:
backend/test-results/swp_program_test_80a9cdf91db642b4bc21ebc6f7434d42.json.
Fixture cleanup and compared source preservation passed. These are synthetic
fixture/in-process HTTP checks, without new network/browser, real outage or
production authentication acceptance. Reports remain local/ignored.

## Task 2.5 — Demo Session & Set Log API

Implemented for demo@gmail.com against the unchanged schema. The same history
supports recording during training, after training or a mixture. No profile is
required. Use the existing Uvicorn/Swagger instructions; restart the server if
it was running before these routes were added.

| Route | Success |
| --- | --- |
| POST /sessions | 201, full detail; optional initial sets, omission means [] |
| GET /sessions | 200, owned headers ordered by session_date DESC, session_id DESC |
| GET /sessions/{session_id} | 200, header and sets ordered by generated set_log_id |
| PATCH /sessions/{session_id} | 200, full detail after partial header correction |
| POST /sessions/{session_id}/sets | 201, full detail after appending one or more sets |
| PATCH /sessions/{session_id}/sets/{set_log_id} | 200, full detail after partial set correction |
| DELETE /sessions/{session_id}/sets/{set_log_id} | 204, empty body; siblings remain, no renumbering |
| DELETE /sessions/{session_id}?confirm=true | 204, empty body; session and all its sets permanently removed |

Read the [approved field contract](../docs/superpowers/specs/2026-11-04-session-set-log-api-design.md)
for complete validation rules. POST always creates a new session, even on the
same date; there is no retry deduplication/idempotency-key guarantee.

For live entry, POST /sessions with a date and optional known start time:

```json
{"session_date":"2026-11-04","start_time":"2026-11-04T18:00:00"}
```

Use the generated session_id from the response. Obtain a visible exercise_id
from GET /exercises; 101 below is an example and must be replaced, not a fixed
seed ID. POST /sessions/{session_id}/sets to save one set or a batch:

```json
{
  "sets": [
    {"exercise_id":101,"set_number":1,"actual_reps":12,"actual_weight":10.25,"rpe":7.5}
  ]
}
```

For retrospective entry, include that same sets array with session_date,
optional start_time/end_time and optional program_id in the initial POST.
Mixed entry may append the remaining sets later, including after end_time.
Set end_time using PATCH /sessions/{session_id}, e.g.:

```json
{"end_time":"2026-11-04T19:00:00"}
```

Correct results with PATCH /sessions/{session_id}/sets/{set_log_id}, e.g.
`{"actual_reps":10}`. PATCH only changes supplied fields; null clears nullable
fields, not required reps/date/IDs. Missing completed uses SQL TRUE on creation;
explicit false or null stays false or null. No results are copied from targets,
no other sets are marked complete, and program prescriptions stay unchanged.

New actual_weight uses kg, 0–999.99 with up to two decimals; null means unknown
or not applicable and differs from zero. RPE is 1–10 with one decimal. Request
decimals must be JSON numbers; responses are exact decimal strings/null.
Do not feed returned decimal strings directly back as numeric request fields.
Reps/rest/RIR allow zero. Dates use YYYY-MM-DD and new datetimes use
YYYY-MM-DDTHH:MM:SS as Asia/Bangkok wall time without offsets/fractions. Year
range: 1000–9999. start_time must be on session_date, end must not precede start,
and overnight workouts are allowed. Missing times remain unknown, not automatic
clock values; there is no stored active/finished status or inferred duration.

Session programs must belong to the demo user. A planned set additionally
references a matching prescription/exercise in that program. A null planned
link permits ad hoc sets with or without a program. New/changed references must
be visible (system or demo-owned); currently selected equipment is not required
for history. Result-only edits preserve historical references. Explicitly clear
planned set links before unlinking/changing an incompatible session program;
legacy foreign-program links can be repaired without deleting recorded results.

One planned prescription or ad hoc exercise cannot reuse its set_number within
a session. Duplicate positions within a submitted batch return 422; collision
with saved positions returns 409. Different planned positions and ad hoc groups
remain distinct; gaps are allowed. Legacy duplicates remain readable and may
receive edits that do not change their key.

Before whole-session deletion, GET detail supplies its date and current set count.
The caller must explicitly send literal confirm=true; omission/false/1/True
returns 422 without deletion. This is the API safeguard. The later frontend must
show the confirmation dialog and irreversible-loss warning before sending it.
Deletion removes all sets present when it commits, so a previously displayed
count may change if another request adds a set. No trash/undo is provided.
Repeated/missing/other-owner deletes return generic 404. The original program,
other sessions and other users are preserved. SQL failures use sanitized 503.

Validation commands from repository root, using the existing .venv:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
.\.venv\Scripts\python.exe -m backend.verify_session_mysql
```

The MySQL runner creates an owned swp_session_test_<uuid> database with eight
exact baseline table definitions and synthetic records. It requires CREATE/DROP
DATABASE privileges and InnoDB, never runs the reset SQL and never writes source
data. It disposes fixture engines, removes only its owned database and hashes all
11 source tables/schema before/after; cleanup/source mismatch fails the report.

Codex directly ran the full 51-test isolated suite (13 Session HTTP tests) and
18 real-MySQL/in-process HTTP checks on MySQL 8.0.46; all passed. Coverage includes
both entry modes/mixing, ownership and planned/ad hoc links, legacy repair,
exact decimals/null/defaults, partial edits, equipment-independent history,
duplicate positions, confirmed cascade deletion, rollback after real writes
with injected errors, and coordinated concurrent append/edit/delete cases.
Latest saved local report:
test-results/swp_session_test_1f60d92f90a945ccbac3114639847160.json.
Fixture removal and source schema/data preservation are true. Independent review
found one legacy unlink issue, reproduced with a failing test and fixed before
the final 51/18 checks. No network/browser, actual outage/failed commit, frontend
confirmation dialog or production authentication acceptance is claimed.
