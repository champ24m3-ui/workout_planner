# Manual Program API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. The user approved native execution with final independent review.

**Goal:** Create and read complete demo-owned workout programs without automatic generation.

**Architecture:** Add a focused program router using existing demo identity and
database error helpers. Validate exact JSON decimals before conversion, save
headers and prescriptions atomically, and use one joined SELECT for detail.

**Tech Stack:** Existing Python .venv, FastAPI, Pydantic, SQLAlchemy, PyMySQL, unittest.

**Spec:** [Approved design](../specs/2026-11-04-program-api-design.md).

## Global Constraints

- Preserve the existing 11-table schema, original SQL files and all seed data.
- Reuse the existing root .venv; execute backend commands from repository root.
- Reuse demo@gmail.com identity; no caller-selected users or login.
- POST /programs, GET /programs, GET /programs/{program_id} only.
- New target_weight values use kg; unknown remains null; legacy units unverified.
- No edits/deletes, generation, AI, frontend, Task 2.5, or dependency changes.
- Preserve existing uncommitted work; no automatic commit, stash, reset or push.
- Use an owned disposable MySQL database; never execute the baseline SQL reset.

## Review Focus

- Decimal tokens very close to precision limits must not pass after float rounding.
- Equipment removal racing creation must serialize through the demo-user lock.
- Reads must preserve legacy/null/empty programs without exposing other owners.
- A failure after one or more real inserts must leave no partial program.
- Fixture cleanup and source-preservation failures must fail the saved report.

---

### Task 1: Validated program HTTP contracts and atomic persistence

**Files:** Create backend/programs.py and backend/tests/test_programs.py;
modify backend/main.py to register the router.

**Interfaces:** Consume demo_user_id(connection, lock=False),
database_unavailable(), and request.app.state.database_engine. Produce
router, ProgramCreate, ProgramHeader, ProgramDetail, and
read_program(connection, user_id: int, program_id: int) -> ProgramDetail | None.
Keep exact-decimal parsing scoped to this endpoint; use a custom APIRoute or
equivalent that preserves JSON numeric tokens before Pydantic validation and
keeps the request schema visible in OpenAPI. Do not alter other route parsing.

- [x] Write HTTP tests before implementation. Valid POST expects 201 and generated
  IDs; GET list expects descending headers; detail expects ordered prescriptions.
  Missing route must fail these assertions with 404 before code is added.
- [x] Run `.\.venv\Scripts\python.exe -m unittest backend.tests.test_programs -v`.
  Expected RED: 201/200 assertions fail because program routes do not exist.
- [x] Add request cases: unknown keys, IDs supplied by caller, empty exercises,
  blank/oversized names, strict integers (bool/string/float rejected), duplicate
  positions, invalid dates including years below 1000, reversed dates, negative
  or overflowing values, nonfinite values and excess decimal precision.
  Pin raw decimal tokens 999.995, 999.99000000000000001 and 7.55 to 422; pin
  999.99 and 10.0 to accepted values, and null to null. Errors must be JSON 422.
- [x] Implement models and three routes following the spec. Use one begin()
  write transaction, demo-user lock, sorted exercise row locks and a current
  equipment locking read. Reject unknown/hidden/incompatible IDs before writes.
  Use SQL defaults for omitted status, bound parameters and generated IDs.
- [x] Use a single LEFT JOIN for read_program; scope the header by demo user,
  preserve nullable legacy values and empty lists, and return DECIMAL strings.
- [x] Add HTTP cases for missing demo user, indistinguishable missing/other-owner
  program 404, legacy fields, repeated exercise at different positions, gaps in
  ordering, sanitized query/commit failures, and complete rollback context exits.
  SQL mocks establish HTTP/error contracts only, not MySQL correctness.
- [x] Run `.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`.
  Expected GREEN: all existing and new isolated tests pass.

### Task 2: Real-MySQL persistence and race acceptance

**Files:** Create backend/verify_program_mysql.py. Reuse safe fixture/report
patterns from backend/verify_equipment_mysql.py and source_snapshot as relevant.

**Interfaces:** Runner entry point `python -m backend.verify_program_mysql`;
saved sanitized JSON under backend/test-results/ with passed, tests_run,
test_database_removed, and source_schema_and_data_unchanged fields.

- [x] Build fixture tests first using exact baseline DDL for users, equipment,
  user_equipment, exercises, programs and program_exercises with InnoDB.
  Use nonbaseline IDs, two owners, synthetic exercises and selections.
- [x] Prove POST/readback with decimals/nulls, duplicate program names, list/detail
  ownership, missing user, legacy/empty programs, creation-time eligibility,
  and saved-program readability following equipment removal. Check raw table
  contents, not only response status. Verify invalid input leaves all rows intact.
- [x] Inject failures after actual header insert and after an exercise insert;
  assert both tables unchanged. Coordinate two creates and creation/removal
  using Events/barriers, bounded waits and request status assertions.
- [x] Hash schema and contents of all 11 source tables before/after; do not write
  to source tables. Create a random-name fixture and remove only that owned DB.
  Close connections/engines before cleanup. Cleanup/source mismatch fails report.
- [x] Run `.\.venv\Scripts\python.exe -m backend.verify_program_mysql`.
  Expected: passed true, no failed/error tests, fixture removed and unchanged
  source schema/data; inspect the saved JSON. Escalate if sandbox blocks runtime
  or local MySQL access; never bypass permission controls.

### Task 3: Documentation, review and handoff

**Files:** Update README.md, backend/README.md, docs/BACKEND_SPEC.md,
docs/ROADMAP.md, docs/CHANGELOG.md, AGENTS.md and other affected status documents.

- [x] Document the final approved contract, examples with eligible IDs looked up
  from /exercises/eligible, kg for new values, decimal response strings, no
  idempotency guarantee, and test commands. Record exact executed evidence.
- [x] Run `git -c core.whitespace=cr-at-eol diff --check`; verify Markdown paths
  and unchanged original SQL hashes. Review all changed Task 2.4 files while
  preserving earlier Task 2.3/AI work already in the dirty working tree.
- [x] Request a fresh code review against this plan/design and working-tree
  files. Review all five Review Focus cases. Fix important findings using a
  failing reproduction, then run the relevant suite; repeat MySQL only when a
  changed behavior or unresolved concern warrants it.
- [x] Report in Thai: delivered behavior, actual isolated/MySQL results, saved
  report path, cleanup/preservation evidence and material limitations. Do not
  claim network/browser/production acceptance or begin another feature.

## Baseline recorded before execution

2026-11-04: repository is a normal checkout on main with prior uncommitted work.
Existing isolated suite passed 26 tests when executed outside the sandbox using
the existing .venv. The sandbox attempt could not access the Store Python target.
No Task 2.4 production code is written yet. Native execution in the existing
checkout is recommended because Task 2.4 depends on uncommitted Task 2.3 code
and the existing machine-local .venv/.env; no worktree will be created without
the user's agreement. Independent review is retained at the end.
