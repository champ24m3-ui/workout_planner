# Task 2.5 — Session & Set Log API design

Status: approved by the user on 2026-11-04; implemented and accepted for local demo scope.
Date: 2026-11-04 (Asia/Bangkok).

Builder completeness review: independent read-only reviewer reported "nothing
important left" on 2026-11-04. This checks whether the draft can be planned;
it is not user approval or implementation/runtime verification.

## Intent and requirements confirmed in conversation

Users may record results during a workout, after a workout, or partly during
and finish entering them later. They may edit saved results, including after
the workout ends. The user explicitly selected whole-session deletion with a
confirmation before deletion, after discussing its benefits and permanent loss
of child sets. Exercise prescriptions in the original program are unchanged.

This is the next backend task in the existing local demo. The existing
demo@gmail.com lookup and 11-table schema remain the boundary. Authentication,
AI, statistics, frontend implementation, recovery/trash, and program editing
are outside this task. Do not start any later feature.

## Approaches and proposed architecture

The conversation established support for both entry modes. A shared Session
API was proposed in the conversation. The user approved this document, including
the recommended shared incremental/batch architecture and detailed contract.

1. **Recommended: one resource model, incremental and batch writes.** Create
   a session with zero or more sets, append one or more sets later, and edit
   individual saved records. Both entry modes share history and validation;
   a batch is saved completely or not at all. This also supports mixed entry.
2. Separate APIs for live and retrospective entry would duplicate validation
   and make switching modes harder. Separate storage is incompatible with the
   preserved schema; separate paths over the same storage add little here.
3. Incremental writes alone can implement both modes, but saving a retrospective
   form would require multiple requests and could leave a partially saved form.

Use the existing Python/FastAPI/Pydantic/SQLAlchemy/PyMySQL stack and root .venv.
The implementation may choose internal helpers and test organization. Preserve
prior uncommitted work; no automatic commit, push, stash, reset or baseline SQL.

## Detailed decisions accepted with document approval

These were proposed to fill gaps in the confirmed high-level requirements and
accepted when the user approved this document, rather than earlier decisions:

- New actual_weight submissions use kg, consistent with new Task 2.4 targets.
  Unknown/not applicable stays null; zero is distinct. Legacy units are unknown.
- New dates/times are local Asia/Bangkok wall times at second precision, stored
  unchanged in existing DATE/DATETIME columns. No automatic timestamps or UTC
  conversion; reject offsets, Z suffixes, fractions and ambiguous formats.
- Session date and optional times may be corrected; ending a workout means
  supplying end_time. A missing end_time can also mean unknown, not necessarily
  an active workout. No status column or automatic completion inference.
- Permit adding, editing and deleting sets after end_time is supplied. Permit
  deleting individual mistaken sets as well as the approved whole session.
- Validate exercise visibility, but do not require currently selected equipment
  to record history. Equipment availability today need not match a past workout.
- Prevent duplicate set positions within each planned exercise or ad hoc exercise
  in a session, using transaction locks and application validation, not a new key.
- Use an explicit confirmation query parameter for session deletion; the future
  frontend must show the actual confirmation dialog. No UI is built in Task 2.5.

## Approved routes

All paths below belong to the existing demo user, never a caller-supplied user_id.

| Method/path | Request | Success |
| --- | --- | --- |
| POST /sessions | Session header and optional sets array | 201, full committed detail |
| GET /sessions | No filters/pagination in this local scope | 200, header array ordered by session_date DESC, session_id DESC |
| GET /sessions/{session_id} | Positive ID | 200, header with all stored sets |
| PATCH /sessions/{session_id} | Nonempty subset of editable header fields | 200, full updated detail |
| POST /sessions/{session_id}/sets | Object with nonempty sets array; one item supports live entry | 201, full session detail after append |
| PATCH /sessions/{session_id}/sets/{set_log_id} | Nonempty subset of editable set fields | 200, full session detail |
| DELETE /sessions/{session_id}/sets/{set_log_id} | Owned parent and child IDs | 204, no body |
| DELETE /sessions/{session_id}?confirm=true | Explicit literal confirm=true | 204, no body; session and its sets removed |

Detail includes exactly the workout_sessions columns and a sets array containing
all set_logs columns. Order sets by set_log_id ascending, preserving entry order;
set_number remains the ordinal within an exercise, not global display ordering.
There is no separate GET for one set because full detail already contains it.
No exercise names or unrelated account/catalog metadata are joined into history.
Existing saved histories, including empty sessions and legacy duplicate positions,
remain readable. Repeated POST /sessions creates a new session; there is no
idempotency-key guarantee or date-based deduplication (two workouts/day are valid).

## Header input and time rules

| Field | Create | PATCH |
| --- | --- | --- |
| session_date | Required YYYY-MM-DD, MySQL range 1000-01-01 to 9999-12-31 | Optional; cannot be null |
| program_id | Optional positive strict JSON integer or null; omitted -> null | Optional; null unlinks only when association rules below permit |
| start_time, end_time | Optional YYYY-MM-DDTHH:MM:SS or null, year 1000–9999; omitted -> null | Optional; explicit null clears that timestamp |
| sets | Optional array, omitted -> []; explicit null rejected | Not accepted; use set routes |

Reject unknown keys and generated IDs. If both times exist, end_time >=
start_time. If start_time exists, its local date must equal session_date; end_time
may be on a later date for an overnight workout. If only end_time is known, its
date must be on or after session_date. Do not invent a missing start time, end
time, duration or session date; session_date remains required even when times exist.
Both past and future calendar values are accepted within range; no scheduling or
real-time clock rule is inferred. Validate a PATCH against the merged saved header,
including retained fields, before writing.

## Set input and preservation

| Field | Rule |
| --- | --- |
| exercise_id | Required on creation; positive strict JSON integer through 2147483647 |
| program_exercise_id | Optional positive strict JSON integer or null; omitted -> null |
| set_number | Required positive strict JSON integer through 2147483647 |
| actual_reps | Required strict JSON integer 0–2147483647 |
| actual_weight | Optional finite JSON number 0–999.99, at most 2 decimal places; new values kg; omitted/null -> null |
| rpe | Optional finite JSON number 1–10, at most 1 decimal place; omitted/null -> null |
| rir, actual_rest_seconds | Optional strict JSON integer 0–2147483647 or null; omitted -> null |
| completed | Optional strict JSON boolean or null; omission uses SQL default TRUE, explicit null preserved |

PATCH may change any field in this table, validating the merged row. Omission
preserves the stored value; null only clears nullable fields. Parent session and
generated IDs cannot be changed. Reject empty PATCH, numeric strings, booleans
as numbers, out-of-range integers, nonfinite numbers, excess decimal precision
and values that would require rounding. Parse decimal tokens exactly for POST
and PATCH without changing other routers. Responses serialize DECIMAL values
as strings or null, following Task 2.4; OpenAPI must describe numeric inputs
and string outputs correctly. Handle unrepresentable exponents and nesting
as JSON-safe validation errors, not 500s.

The caller records actual results: no automatic copying from target_weight,
target_sets or target reps, no limit to target_sets, no inferred RPE/RIR
conversion, and no automatic marking of other sets as completed. A completed
flag is the user's entry, not external proof that the set was performed.
Duration/distance exercises need a later contract; do not reinterpret reps or
rest seconds as duration/distance.

## Ownership, references and duplicate positions

- Resolve the existing demo user on every route; a profile is not required.
- A non-null session program_id must reference a program owned by that user.
- A newly supplied/changed exercise reference must be a system exercise (NULL
  creator) or owned by the demo user. Unknown or hidden references use generic
  errors. Equipment selection is not consulted for history writes or reads.
- A non-null program_exercise_id requires a non-null session program_id; that
  prescription must belong to that program and its exercise_id must match.
  Ad hoc sets have null planned links and are allowed with or without a program.
- Before changing session program_id, validate every retained planned link
  against the proposed program. Reject incompatible changes atomically; never
  silently unlink sets. A caller may explicitly clear/change set links first.
- Check references for newly created sets and changed references. A result-only
  PATCH preserves unchanged historical references without reapplying current
  exercise visibility. Session program changes revalidate associations; changing
  date/time alone does not rewrite or reclassify legacy sets.
- Duplicate key within one session: (program_exercise_id, set_number)
  for planned sets; (exercise_id, set_number) for ad hoc sets. These are separate
  groups; the same exercise can occur at distinct planned positions and ad hoc.
  Gapped set numbers are allowed. Reject duplicate keys inside one submitted
  batch as 422; a key occupied by an existing different set is 409. A PATCH
  that does not change its key may edit a legacy duplicate without forcing
  cleanup; new or changed keys must not collide. No SQL constraint is added.

## Deletion and confirmation boundary

The user approved permanent whole-session deletion after confirmation. Preserve
the existing ON DELETE CASCADE from set_logs: all child sets of the chosen owned
session are removed; the program, prescriptions and other sessions remain.

At the API boundary require the exact query value confirm=true; missing, false
or any other value is 422 with no deletion. A caller explicitly selects true
in Swagger. This is a deliberate-request safeguard, not proof a human saw a dialog.
The future frontend must show the selected date and number of sets, warn that
deletion cannot be undone, and call DELETE only after the user confirms. GET
detail supplies this information; no preview token, trash or restoration is added.
The displayed count is a read-time snapshot; delete acts on the entire session
at its commit time, including sets added before that deletion wins the lock.

Individual-set deletion removes only that child; gaps remain and siblings are
not renumbered. A repeated delete returns the same generic 404 as any missing
owned resource, not 204. No real demo history is deleted during testing.

## Errors, transactions and concurrency

- 404 for missing demo user. Missing/other-owner session has the same generic
  Session not found detail; a child not in the owned parent is Set log not found.
- 422 for malformed input, missing confirmation and invalid/hidden references;
  409 only for a position already occupied by another saved set. No raw IDs or
  other-user details are exposed by generic reference errors.
- SQLAlchemy errors use the existing sanitized 503 Database unavailable response.
- GET is read-only. Detail uses a single owner-scoped LEFT JOIN so the header
  and sets come from one statement snapshot, including an empty child list.
- Every write uses one engine.begin() transaction, locks the demo user first
  (the existing coordination rule), then the owned session when present. Lock
  other referenced rows in a consistent sorted order; use current locking reads
  for reference and duplicate checks. Scope all mutations by verified owner and
  parent, bind all values, and allowlist mutable columns.
- Validate readback before committing, and report success only after commit.
  Errors after header, any batch item, UPDATE or DELETE roll back all changes
  in that request. Deletion of a session and cascading children is atomic.
- This serializes API writers for the demo user: competing appends to one key
  yield one success and one conflict; nonoverlapping appends both persist;
  edits merge only supplied fields using current saved values under lock.
  A delete racing an append/update is ordered by the same lock: a mutation that
  wins first commits before deletion; a delete that wins first makes the later
  mutation return 404. No resurrection or cross-session loss is permitted.
- Concurrent edits of the same field use the later serialized write. No version
  field or optimistic-concurrency token is introduced. External writers must
  coordinate separately; API locking is not protection against arbitrary SQL.

## Validation and handoff required after design approval

Use the existing .venv from repository root, preserving the working tree and
source database. Build isolated HTTP tests and a disposable-MySQL runner with
exact baseline DDL for users, equipment, exercises, programs, program_exercises,
workout_sessions and set_logs; additional fixture tables only if required by
reused setup helpers. Use synthetic data and nonassumed generated IDs. Never
execute the baseline reset, create_all, seed import or source-history writes.

Acceptance must cover both entry modes and mixing, batch all-or-nothing writes,
empty and legacy reads, complete/partial PATCH preservation, exact decimals and
null/default rules, date/time boundaries and overnight sessions, all ownership
and planned/ad hoc associations, duplicate-key checks, and result-only editing
after equipment removal. Cover rejected deletes without confirmation, child
scope, cascade, nonrenumbering, preservation of source programs/other sessions,
and continued editing after end_time. Demonstrate rollback with injected errors
after real INSERT/UPDATE/DELETE, including parent cascade deletion. Coordinate
duplicate and nonoverlapping concurrent appends, overlapping partial patches,
and delete/append in both orders with bounded waits and status/row assertions.

Require fixture InnoDB; drop only a newly owned random-name test database,
dispose engines before cleanup, hash all 11 source tables/schema before/after,
and save sanitized JSON under ignored backend/test-results/. Cleanup or source
preservation failure makes the report fail. Separate isolated, real-MySQL
in-process HTTP, network, frontend and production evidence. No runtime pass is
claimed by design approval. Update affected current-state documentation and CHANGELOG
after implemented validation; do not mark Task 2.5 complete from this document.
