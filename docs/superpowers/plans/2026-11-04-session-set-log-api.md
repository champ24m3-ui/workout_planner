# Session & Set Log API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Record and manage demo-owned workout sessions and actual sets during or after workouts.

**Architecture:** One Session resource supports initial batch sets, later appends,
partial edits and confirmed cascade deletion. Separate input models/exact JSON
handling from owner-scoped persistence and routing. Reuse existing user locks,
decimal scalar validation and disposable MySQL test conventions.

**Tech Stack:** Existing root .venv, Python, FastAPI, Pydantic, SQLAlchemy text queries, PyMySQL, unittest.

**Spec:** [Approved design](../specs/2026-11-04-session-set-log-api-design.md).

## Global Constraints

- Preserve all 11 tables, both baseline SQL files, seed, and existing API contracts.
- Reuse the root .venv and local backend/.env; run from repository root; never print credentials.
- demo@gmail.com lookup only; no login, caller-selected identity or schema creation.
- New actual_weight uses kg; unknown stays null; legacy units remain unverified.
- Dates/times use explicit Asia/Bangkok wall values, second precision, without offsets.
- Support all eight approved routes, including DELETE /sessions/{id}?confirm=true.
- No frontend, AI, statistics, duration/distance, trash/restore or later feature.
- Preserve earlier dirty-tree work; no automatic commit, push, stash, reset or worktree copy.
- MySQL acceptance uses only a newly owned random fixture; never execute baseline reset.

## Review Focus

- PATCH decimal tokens require the same exact parsing as POST, with numeric OpenAPI inputs.
- A merged PATCH must validate retained time/reference values without clearing omitted fields.
- Current equipment removal cannot block retrospective history or result-only edits.
- Duplicate protection must distinguish planned positions/ad hoc exercises and tolerate unchanged legacy keys.
- Delete/append races and errors after real cascading DELETE cannot lose unrelated history or leave partial state.

---

### Task 1: Session contracts and atomic persistence

**Files:** Create backend/session_models.py, backend/sessions.py,
backend/tests/test_sessions.py; modify backend/main.py to register sessions.router.

**Interfaces:** session_models produces SessionCreate, SessionPatch, SetCreate,
SetPatch, SetBatch, SessionHeader, SetResponse, SessionDetail and SessionJSONRoute.
sessions produces router and read_session(connection, user_id: int,
session_id: int) -> SessionDetail | None. Consume demo_user_id(connection,
lock=False), database_unavailable(), request.app.state.database_engine, and
existing decimal/date scalar helpers from backend/programs.py without changing
the existing program route behavior.

- [x] Write HTTP tests first: test_create_session_with_initial_sets expects 201,
  generated IDs and DECIMAL string/null fields; test_read_list_detail_and_empty
  expects 200, owner-scoped rows and empty children; missing routes must fail.
- [x] Run `.\.venv\Scripts\python.exe -m unittest backend.tests.test_sessions -v`;
  observe missing-route failures before implementation. Escalate only if sandbox
  blocks the existing interpreter; do not recreate the environment.
- [x] Implement strict request models and route-local JSON parsing for POST/PATCH.
  Pin raw 999.99000000000000001, 7.55, nonfinite/extreme exponent/nested bodies
  to 422 on both methods, before database work; 999.99 and 7.5 remain exact.
- [x] Test header boundaries: session_date required, no offsets/fractions, years
  1000–9999, overnight permitted, start-date mismatch/reversed merged times 422;
  optional timestamps/nulls preserved, numeric strings/bools/unknown IDs rejected.
- [x] Implement read helpers with one owner-scoped LEFT JOIN, sets ordered by
  set_log_id; list ordered by session_date DESC, session_id DESC. Legacy/null
  fields and empty/duplicate histories remain readable without mutation.
- [x] Implement create/append using one engine.begin() and demo-user-first lock,
  owned session lock, sorted reference locks/current reads and precommit readback.
  Batch validation precedes inserts; each requested batch is fully atomic.
- [x] Pin test_planned_and_ad_hoc_relationships: unknown/hidden exercises,
  other-owner programs, exercise/prescription mismatch and planned-without-program
  all 422; ad hoc with null links succeeds without selected equipment/profile.
- [x] Pin duplicate rules: within-batch duplicate -> 422; existing occupied key
  -> 409; planned positions and ad hoc are separate groups, gaps allowed.
- [x] Implement header/set PATCH against current saved values under lock; update
  only explicitly supplied allowlisted fields. Recheck changed references and
  session program association, but result-only edits retain historical references.
- [x] Pin test_partial_edits_preserve_history: actual_reps=0, completed=false/null,
  omitted completed default TRUE, nullable clears, unchanged legacy duplicate key,
  session_date/start_time joint correction, edits/appends after end_time succeeds.
- [x] Implement scoped child DELETE and confirmed parent DELETE. Pin exact query
  true only (false/1/True/omitted -> 422), 204/no body, repeated/missing/other-owner
  -> 404, no sibling renumbering or original-program mutation.
- [x] Test generic 404/422/409 and sanitized 503 on reads/writes/commit failures;
  validate transaction exception exits, invalid inputs cause no write. Check
  all request schemas and DECIMAL response schemas in OpenAPI.
- [x] Run `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`;
  require existing and new isolated suites to pass.

### Task 2: Disposable real-MySQL acceptance

**Files:** Create backend/verify_session_mysql.py.

**Interfaces:** `python -m backend.verify_session_mysql`; report under ignored
backend/test-results/swp_session_test_<uuid>.json with passed, tests_run,
test_database_removed, source_schema_and_data_unchanged and sanitized failures.
Reuse protected_snapshot and coordinated event patterns from verify_program_mysql.

- [x] Prepare exact baseline fixture DDL including users, equipment,
  user_equipment, exercises, programs, program_exercises, workout_sessions,
  set_logs (user_equipment only to reuse fixture/equipment-removal tests).
  Use multiple synthetic owners/positions/exercises, InnoDB and owned UUID guard.
- [x] Test live empty create -> append -> end -> later edit/append and initial
  retrospective batch round trips; inspect raw SQL rows, generated IDs,
  decimals/nulls/defaults and header/list/detail ordering.
- [x] Test reference mismatches, owner scoping including wrong-parent children,
  planned/ad hoc duplicates/legacy-key edits and invalid inputs preserve all rows.
  Remove equipment and change synthetic exercise visibility to pin historical edits.
- [x] Test confirmed cascade deletion preserves other sessions/programs/owners;
  single-set deletion leaves ordinal gaps. Test failed/missing confirmation is read-only.
- [x] Inject errors after actual header/child INSERT, header/child UPDATE,
  single-child DELETE and session cascading DELETE; assert all fixture rows
  match before each failed request. Mocked SQL errors alone are insufficient.
- [x] Coordinate real overlapping duplicate appends (201/409), nonoverlapping
  appends (201/201), partial field edits (both values retained), and delete/append
  in each order (201/204 or 204/404). Use bounded Events/futures, not timing guesses.
- [x] Snapshot all 11 source tables/schema before/after. Dispose fixture engines,
  drop only the owned test DB and fail overall on cleanup/source mismatch.
- [x] Run `.\.venv\Scripts\python.exe -m backend.verify_session_mysql` and inspect
  saved JSON: all checks pass, no failed/error tests, cleanup/preservation true.
  Follow environment escalation if local runtime/database access is blocked.

### Task 3: Documentation, independent review and handoff

**Files:** Update README.md, backend/README.md, AGENTS.md, docs/BACKEND_SPEC.md,
docs/ROADMAP.md, docs/CHANGELOG.md and affected current-state documents. Add
docs/superpowers/plans/2026-11-04-session-set-log-api-progress.md for executed evidence.

- [x] Document final routes, initial/live/mixed examples, date/time/unit rules,
  exact PATCH/default semantics, duplicate errors, permanent deletion confirmation
  and future frontend dialog boundary; no claim of browser UI validation.
- [x] Verify changed Markdown local targets/whitespace and both SQL hashes;
  inspect diff with existing Task 2.3/2.4 dirty work preserved.
- [x] Use an independent read-only code reviewer against this spec/plan. Fix
  important findings with a failing reproduction and relevant rerun; repeat MySQL
  only if behavior changed or a material database concern remains.
- [x] Record actual isolated/MySQL counts, report, cleanup/source preservation
  and limitations. Mark Task 2.5 complete only on executed evidence. Report in Thai;
  no commit/push or later feature.

## Execution context and plan self-review

The user approved the complete design and already requested implementation.
Native execution in this checkout is the proposed continuation: Task 2.5 depends
on earlier uncommitted equipment/program modules and machine-local .venv/.env.
Do not copy those into another workspace. The approval covers this scope;
implementation details here do not expand the approved APIs or product behavior.
Independent review follows implementation; no delegation of implementation.

Self-review: all design sections map to Tasks 1–3; all five Review Focus cases
have specific isolated/MySQL checks above; producer/consumer names are consistent.
No new runtime baseline is claimed from planning. Historical 38-test and 11-check
Program acceptance remains historical and cannot establish Session acceptance.
