# Task 2.4 — Manual Program API design

Status: approved by the user on 2026-11-04; implemented and locally tested.
Date: 2026-11-04 (Asia/Bangkok).

## Intent and confirmed scope

The user chose to save manually supplied programs before automatic generation.
The user confirmed kilograms (kg) for target_weight and accepted three operations:

- POST /programs: save a complete program and its prescribed exercises together.
- GET /programs: list the existing demo user's programs.
- GET /programs/{program_id}: read one owned program with ordered exercises.

Programs must contain at least one exercise compatible with explicitly selected
equipment. Identity continues to use the existing demo@gmail.com lookup, without
caller-selected user IDs or login. No automatic generation, AI, updates, deletes,
workout logging, frontend, schema changes, or seed changes are included.

## Approaches considered

1. Save and read manually supplied programs first: chosen by the user. This
   establishes persistence independently of later generation rules.
2. Build automatic generation together with persistence: deferred by the user;
   it needs training rules and potentially provider integration.

For the chosen approach, one nested POST is proposed instead of separate header
and exercise writes. It prevents partially saved programs and fits the accepted
complete-program operation. Python, FastAPI, Pydantic, SQLAlchemy text queries,
PyMySQL, and the existing root .venv remain the implementation platform.

## Approved detailed contract

The details below were proposed in this document and accepted when the user
approved the draft. They supplement the confirmed high-level scope above.

### Request

POST /programs accepts an object containing:

| Field | Rule |
| --- | --- |
| program_name | Required string, trimmed, nonempty, maximum 100 characters |
| focus_area | Optional string up to 50 characters or null; omitted becomes null |
| program_type | Optional string up to 50 characters or null; omitted becomes null |
| start_date, end_date | Optional ISO YYYY-MM-DD strings or null; omitted becomes null |
| status | Optional string up to 20 characters or null; omission uses SQL default ACTIVE |
| exercises | Required JSON array with at least one prescription |

Optional text fields preserve their supplied text; no invented enum or training
meaning is imposed. Both dates present requires end_date >= start_date. Reject
datetime strings, dates outside MySQL DATE range 1000-01-01 through 9999-12-31,
unknown keys, and caller-supplied generated IDs/user IDs.

Each prescription accepts only these fields:

| Field | Rule |
| --- | --- |
| exercise_id | Required positive strict JSON integer within signed SQL INT |
| day_order, exercise_order | Required positive strict JSON integers within signed SQL INT |
| target_sets, rep_min, rep_max | Required positive strict JSON integers within signed SQL INT; rep_max >= rep_min |
| target_weight | Optional finite decimal JSON number, 0–999.99, at most two decimal places; kg; omitted/null stays null |
| target_rpe | Optional finite decimal JSON number, 1–10, at most one decimal place; omitted/null stays null |
| target_rest_seconds | Optional strict JSON integer, 0–2147483647, or null; omitted stays null |

Reject booleans and numeric strings for numeric request fields and reject values
that would require rounding. Parse decimal JSON tokens without a binary-float
round trip before validation; exact token value determines precision acceptance.
Decimal arithmetic preserves SQL precision. The
response serializes DECIMAL values as decimal strings (or null), making exact
values explicit. For example, weight 10.25 returns "10.25" and RPE 7.5 returns
"7.5". Response schemas describe this distinction from request JSON numbers.

The (day_order, exercise_order) pair cannot repeat. Orders may have gaps; they
are positions, not weekdays. Reusing an exercise at different positions is
allowed. No weekly schedule, maximum volume, timing, fitness-level, or rep-range
recommendation is inferred from these storage fields. Duration/distance-specific
prescriptions are outside this contract; rep fields retain their existing meaning.

### Visibility and equipment

Before insertion, every exercise must exist, have NULL creator or belong to the
demo user, and reference equipment currently selected by that user. Bodyweight
is explicitly selected like other equipment. Unknown, other-user-owned, and
equipment-incompatible exercises return a generic 422 without disclosing another
user's catalog data. One invalid prescription rejects the entire program.

Saved prescriptions remain readable if equipment is later removed. Equipment
compatibility is a creation-time check; no saved program is rewritten. The kg
agreement applies to newly submitted loads; legacy load units are unverified
and their stored numbers must not be converted or relabeled as verified kg. Reads
return saved exercise IDs and prescription fields, without joining exercise names
or exposing later catalog metadata. This avoids silently exposing renamed custom
exercise data following an external ownership change. Profile presence is not
required. Program names need not be unique; each successful POST creates a new
program. There is no retry deduplication/idempotency-key feature in this scope.

### Responses and errors

- POST returns 201 and the complete committed program detail.
- GET /programs returns 200 and a JSON array of program headers (the eight
  programs table columns), sorted by program_id descending; empty returns [].
  No filtering or pagination is proposed for this local demo.
- GET detail returns 200 with a header plus exercises sorted by day_order,
  exercise_order. Each prescription includes all program_exercises columns,
  including generated program_exercise_id and program_id.
- Nonexistent or another user's program returns 404 with the same generic
  "Program not found." detail; missing demo user returns the existing 404.
- Invalid path IDs, payloads, dates, decimal ranges/precision, duplicate positions,
  or exercise references return 422. No partial writes are retained.
- SQLAlchemy errors use the existing sanitized 503 "Database unavailable.".

Example request (exercise_id must be replaced with a currently eligible ID):

```json
{
  "program_name": "Home program",
  "exercises": [
    {
      "exercise_id": 19,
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

## Persistence and concurrency

Reuse demo_user_id and database_unavailable. Add backend/programs.py and register
its router in main.py. Write only programs and program_exercises. Use bound SQL
values, explicit column allowlists, and one engine.begin() transaction. Lock the
demo user first (matching equipment PATCH), then requested exercises in ascending
ID order. Use current locking reads for equipment compatibility. Validate all
references before INSERT; obtain generated IDs from insert results. Validate
readback before commit and return success only after commit. An exception after
the header or any prescription rolls back the whole program. Concurrent creates
produce separate complete programs; equipment changes through the existing PATCH
serialize using the same demo-user lock. External writers must coordinate.

GET detail uses one LEFT JOIN SELECT for header and prescriptions so they cannot
be assembled from different statement snapshots even under READ COMMITTED;
scope the header by demo user. Reconstruct an empty list for a header without
children. Use the same read helper for POST readback.
Existing legacy program headers and empty prescription lists are read faithfully,
including nullable fields. Only new POSTs enforce the nonempty-program policy.

## Validation and completion evidence

Use the existing .venv from the repository root. Add isolated HTTP tests for
request/response boundaries, demo scoping, no writes on invalid input, generated
IDs, read ordering, nullable fields, sanitized failures, and transaction exits.

Add a disposable real-MySQL runner following verify_equipment_mysql.py: create
only an owned random-name fixture database, extract exact baseline table DDL,
require InnoDB, and use synthetic data. Never execute the baseline reset. Cover
round trips, exact decimals/nulls, ownership, compatibility, dates/ranges/order,
rollback after actual header/child writes, and coordinated concurrent creation
and equipment changes. Remove only the owned fixture database and save sanitized
JSON evidence. Close fixture connections and dispose fixture engines before
cleanup. Cleanup or source-preservation failures must make passed false.
Compare source table/schema/data hashes, including existing
programs, prescriptions and workout history, before/after. Do not write real demo
programs merely to test. Execution requiring additional permissions must follow
the environment's approval mechanism.

Update BACKEND_SPEC, README/backend README, ROADMAP, CHANGELOG and affected
documents after implementation. Keep prior uncommitted work intact. Mark Task
2.4 complete only against executed checks with saved MySQL evidence; isolated,
real-MySQL in-process HTTP, network/browser and production evidence remain
distinct. Task 2.5 and AI remain unstarted. No automatic commit/push is included.
