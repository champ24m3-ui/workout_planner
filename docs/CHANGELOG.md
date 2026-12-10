# Changelog

## 2026-12-10 — Starting weights for beginners from body data

For Beginner and Novice users, the generator now proposes a first-session
`target_weight` for each exercise without a record. It uses body weight,
height (BMI-capped effective weight), sex and age, with the formula agreed with
person 1 (see BACKEND_SPEC "first-session loads"). The preview still runs three
SELECTs: the latest body weight comes from a subquery inside the profile SELECT.
Levels 3–5 and records are unchanged. Core, bodyweight, band and full-body
exercises get no load, and neither do bar exercises whose load is under the
empty bar. After the first logged session, the weight suggestions take over.

Checks:
- 110 unit tests pass. New tests cover the agreed example table, the
  adjustments, the level and record rules, and `body_of`.
- The real local MySQL was read only, nothing written. ping (Intermediate)
  gets no loads, as agreed. ping's data run as Beginner gives loads for 9 of 15
  exercises, for example Smith Machine Bench Press 17.5 kg and Dumbbell Bench
  Press 8 kg.

The proposal table had one hand-calculation error: the woman's Lat Pulldown is
10 kg, not 12.5 kg.

## 2026-12-10 — History: show the day trained ("Upper") instead of the program name

Each History row now shows the short name of the day that was trained
("Upper", "Lower", "Push", "Pull", "Legs", "Full Body") instead of the long
program name ("Upper/Lower/Upper 3 วัน/สัปดาห์"). Sessions only store
`program_id`, so the page loads each session's sets and its program
(`GET /sessions/{id}`, `GET /programs/{id}`, one request per program) and takes
the `day_order` of the first planned set, the same rule as SessionDetail.
The program name shows while that loads, if the program type is not a
generated split, or if the session has no planned sets. Sessions with no program
now say "ฝึกอิสระ". New `programDayNames()` and `sessionDayName()` in
`lib/dayTypes.js`. Frontend only. Checks: lint 0 warnings; build passes;
headless Chrome as ping: all 4 rows match the days worked out separately from
the API (Upper, Upper, Lower, Upper).

## 2026-12-10 — Page: favorite / excluded exercises (branch `feat/exercise-preferences`)

New page `/settings/exercises` (`pages/ExercisePreferences.jsx`), opened from a
"ท่าที่ชอบ / ไม่เอา" row in Settings. It lists the user's eligible exercises
(stretches hidden) grouped by muscle, plus any exercise that already has a
preference but is no longer eligible, so it can be cleared. Each row has a
heart (favorite) and a ban (excluded) toggle; tapping the active one clears
it. Search box and filter buttons ทั้งหมด / ชอบ / ไม่เอา with counts. API calls
in `api/preferences.js`: `GET /preferences`, `PUT` and `DELETE
/preferences/{exercise_id}`.

Checks: lint 0 warnings; build passes. The API was exercised in-process
against the real local MySQL as ping (set, switch, 422, 404, delete twice);
nothing was left stored. The page itself was not clicked through in a browser
by Claude: ping has no equipment on this machine, so its list is empty here.
Needs a test on a phone before merging into main.
Tested before the merge on another machine (headless Chrome, phone size, as
ping, with equipment): 11/11 passed: the Settings row opens the page;
excluded/favorite are stored; the preview drops excluded exercises and picks the
favorite; switching keeps one row; the filter, clearing and search work; 404/422
are returned for bad input. The test preferences were deleted.

## 2026-12-10 — Exercise preferences API; generator uses favorites

New `backend/preferences.py`: `GET /preferences`, `PUT /preferences/{exercise_id}`
(`favorite` or `excluded`, one `INSERT ... ON DUPLICATE KEY UPDATE`), and
`DELETE /preferences/{exercise_id}` (204). Only exercises the user can see
(system or their own) can be set; others → 404. The generator's eligible-exercise
query now also returns `is_favorite`, and favorites are picked before other
exercises of the same muscle group (after "used less in this program"). Excluded
exercises were already skipped. Uses the existing table; no schema or seed change.

Checks: 106 unit tests pass (new `tests/test_preferences.py` and a generator
favorite test). On the real local MySQL, inside a rolled-back transaction:
insert favorite, switch favorite → excluded, the list query, `is_favorite` = 1
and the excluded exercise absent from the eligible list; 0 rows remained after
rollback. Frontend page is on branch `feat/exercise-preferences`.

## 2026-12-10 — Settings: edit one item at a time; setup days as a week bar

Settings rows (ระดับ, เป้าหมาย, ตาราง, สถานที่, ส่วนสูง / อายุ) are now buttons.
Each opens a bottom sheet (`components/settings/EditSheet.jsx`) with the same
controls as setup and a "บันทึก" button. Only changed fields are sent, through
the existing `PATCH /profile` and `PATCH /user-equipment`; no backend change.
Editing birth year keeps the saved month and day. If goal, days or minutes
changed, a dialog asks whether to create a new program (goes to
`/programs/new`); "ไว้ทีหลัง" keeps the current one. "ตั้งค่าใหม่ทั้งหมด" is
unchanged. Setup option lists moved from `Setup.jsx` to
`lib/setupOptions.js` so both pages share them.

Setup: the days question is now a big number with a 7-segment week bar that
fills up to the chosen day count, instead of a 4-column grid with an empty
cell. The days and split-style questions no longer auto-advance; they have a
"ถัดไป" button. Goal and minutes still auto-advance.

Checks: lint 0 warnings; build passes. Not clicked through in a browser by
Claude; the user opened the pages locally.

## 2026-12-10 — Logger cards: shorter header with suggestion

Every exercise card header now has only the exercise name and, when there is
one, the weight suggestion. The muscle and target line ("ขา · เป้า 3×8–10",
"เพิ่มเอง") is gone: the target reps already show in the REPS placeholder and
the set count in 0/3. The backend's long reason is no longer shown. Same
weight: "ใช้น้ำหนักเดิม 73 kg" (grey, one line). Change: "↗ เพิ่มเป็น 90 kg"
(brand) or "↘ ลดเป็น 81.5 kg" (danger), with a short reason on a small line
below: "ครั้งก่อนเบาไป (RPE 6)", "ครั้งก่อนได้ 13 ครั้ง เกินเป้า",
"ครั้งก่อนหมดแรง ได้แค่ 4 ครั้ง". It is built in `shortReason()` in
`ExerciseCard.jsx` from the suggestion's last_reps/last_rpe and the program's
rep_max/target_rpe, using the same rules as `backend/suggestions.py`. Checks:
lint 0 warnings; build passes; headless Chrome as ping passed 9/9 (real data,
plus mocked −5% and +10% cases, plus the API failing). Test sessions were
deleted.

## 2026-12-10 — Logger shows weight suggestions

`api/programs.js` gets `getSuggestions`. `Logger.jsx` loads
`GET /programs/{id}/suggestions` once next to the program; if it fails the
logger works as before. A program exercise card with a suggestion shows
"แนะนำ 63 kg (+5%)" (green ↑), "ลด … (−5%)" (red ↓) or "ใช้น้ำหนักเดิม" (grey)
plus the backend's Thai reason. The suggested weight comes first in the kg
placeholder and is what an empty kg box saves, before the last time's weight
and the program target. Ad-hoc exercises have no suggestion. Not built or run
here (no Node.js on this machine).

## 2026-12-10 — RPE sheet: clearer wording

The RPE descriptions now say what the number means in plain words: "ในเซ็ตนั้น
ยังยกต่อได้อีก N ครั้งก่อนหมดแรง" instead of the short "เหลืออีก N ครั้ง",
which users could read the wrong way. RPE 9.5 and 10 also say it in full. The
subtitle is now "ตอนวางน้ำหนักลง ยังยกต่อได้อีกกี่ครั้ง" (one line on a phone),
and the duplicated "7:" prefix before the description is gone, since the big
number already shows it. Only text in `components/logger/RpeSheet.jsx` changed.
Checks: lint 0 warnings; build passes; headless Chrome as ping passed 5/5 (all
9 values, no overflow, "เสร็จ" fills the RPE cell). The test session was
deleted; ping's own sessions were not touched.

## 2026-12-10 — Weight suggestions from the last workout (backend)

New `GET /programs/{id}/suggestions` in `backend/suggestions.py` (option B,
rules agreed with person 1): for each program exercise, the last finished
session's heaviest set decides +10/+5/0/−5/−10% (see BACKEND_SPEC and
FRONTEND_SHARED §7 "แนะนำน้ำหนัก"). Read-only, one new SELECT with a
correlated subquery; no schema change. `backend/tests/test_suggestions.py`
covers the rule table, rounding and limits, the hardest-set pick, and the
endpoint (200, 404, 401 before SQL, 503 without leaking). 100 backend tests
pass. On the local MySQL, inside a transaction that was rolled back, the
query picked the newest finished session and ignored the open one; the DB
still had 0 sessions afterwards. Frontend display is not done yet.

## 2026-12-10 — Weight trend card on the home page

Frontend only (`GET /body-measurements`), modelled on a smart-scale app
screenshot but in the app's colours. New `components/WeightTrend.jsx` below
START on the Dashboard shows a large weight (decimals smaller,
"65.95 kg"), its date and time, and the change from the previous weigh-in
("ลดลง 0.1 kg จากครั้งก่อน (2 วันก่อน)", or "วันเดียวกัน"). Below that is a
chart of the last 8 weigh-ins, one per step: a 2px brand line, a dot per
weigh-in, a fading brand gradient, solid hairline grid, y labels on the
right, and a d/M label under each dot (the time when it is the same day as the
previous dot). Tapping or hovering a dot puts its value, date and change in
the big number ("ค่าที่เลือก"); leaving with the mouse goes back to the
latest; arrow keys and Esc do the same. "บันทึก ›" opens Settings. With 1
weigh-in only the number shows; with none there is a short prompt. The
width-measuring hook moved to `lib/useWidth.js`, shared with the Settings
chart. Checks: lint 0 warnings; build passes; headless Chrome passed 9/9 on
ping's real data and intercepted mock data (8 points as in the example, 1 and
0 entries; nothing written to the DB), including mouse, touch, keyboard, and
the Settings chart still drawing.

## 2026-12-10 — Logger: RPE picker sheet

The RPE text box in a set row is now a button that opens
`components/logger/RpeSheet.jsx`, a bottom sheet with 6–10 in 0.5 steps. The
chosen value is shown large with a Thai label and how many reps were left
(for example 8.5: "เหลืออีก 1 ครั้ง อาจได้ 2"). "ล้าง" clears the RPE and
"เสร็จ" applies it. The value still goes through `parseSetForm` and the same
API, and the DB check (1–10) is unchanged. An older value under 6 still shows,
just without a description. The sheet sits outside the swipe area, so touching
it cannot drag the row. kg (`inputMode="decimal"`) and reps
(`inputMode="numeric"`) still open the phone's number pad. Not built or run
here (no Node.js on this machine).


## 2026-12-10 — Logger: swipe a set left to delete it

In `ExerciseCard.jsx`, swiping a set row left past half way leaves it open with
a red "ลบ set" button behind it. Tapping the open row closes it. This works for
empty rows (the row is just removed) and saved rows (the existing
`DELETE /sessions/{id}/sets/{set_log_id}`; the row disappears instead of
turning back into an empty row). Built on pointer events with
`touch-action: pan-y`, so a vertical swipe still scrolls the page; no new
library. Each empty row now has its own id (`blanks` instead of `extraRows`),
so the row you swipe away is the one removed and numbers typed in other rows
stay put. Keyboard users still delete a saved set by tapping it and pressing
🗑. A hint line under the list in `Logger.jsx`. No backend or DB change.
Checked on person 3's machine: `npm run lint` flagged reading a ref during
render (the empty-row id counter), so the ids now come from a module-level
counter. Lint 0 warnings; build passes; headless Chrome as `ping` passed 9/9:
the hint shows; swiping an empty row removes only that row and keeps "50"
typed in the next row; a 30px swipe snaps back; a vertical drag does not
open the button; ✓ still saves; tapping a saved row still edits; tapping an
open row closes it without editing or deleting; swiping a saved set deletes
it in the DB with no new empty row; a touch swipe works. The test session was
deleted.

## 2026-12-10 — Weight chart in Settings

Frontend only (uses `GET /body-measurements`). New `components/WeightChart.jsx`,
a hand-drawn SVG with no new package, under the weigh-in form. It draws one
2px line in the brand colour on a time scale, with a 10% area wash, 3–4
round y ticks, the first and last date on the x axis (times when every point
is on the same day), and the latest value at the line's end with a dark halo.
Above the chart is a summary ("▼ −3.3 kg ตั้งแต่ 1 พ.ย. · 8 ครั้ง") in text
colours, because a weight change is not good or bad by colour. Pointer or
touch drags a crosshair and tooltip that snap to the nearest point (ties go to
the newer one); arrow keys do the same when focused. "ดูเป็นตาราง" lists every
weigh-in. With fewer than 2 weigh-ins the page asks for more instead of
drawing a chart. The colour was checked with the dataviz validator: contrast
on `ink` passes; the lightness-band rule is for multi-series palettes and does
not apply to one series. Checks: lint 0 warnings; build passes; headless
Chrome passed 7/7 on ping's real data plus intercepted mock data (multi-day
and single entry), so no test weight was written; there is no delete API for
weigh-ins.

## 2026-12-10 — Generator: sets/reps by level and training days

Person 1's new rule replaces the goal-based sets/reps. Levels 1–2 get
3 × 8–10 at RPE 8. Levels 3–5 get 6–8 reps to failure (RPE 10): 2 sets when the
program has 3+ days, 3 sets when it has 1–2. The goal now only sets rest
(`REST_SECONDS`, unchanged values). New `prescription()` in
`backend/generator.py`; the test for it covers all 5 levels, both day
bands and a 2-day custom plan with 4 days in the profile. The records test now
expects 83.0 kg (10 reps at RPE 8) instead of 89.5. DEMO_SCRIPT and
PERSON3_LOGGER_DEMO wording updated; BACKEND_SPEC has an update section. No
API, schema or SQL change. 95 backend tests pass. Programs saved before this
keep their old numbers.

## 2026-12-10 — Cleanup, red danger buttons, demo script for new features

Removed `pages/NewProgram.jsx` and `pages/Onboarding.jsx`: nothing imported
them, and a scan found no other unused file. The danger buttons ("ทิ้ง
workout", the logger and confirm dialogs) showed white text because
`text-fg` in `BTN_SECONDARY` beat `text-danger`. New `BTN_DANGER` in
`lib/ui.js` is used instead. `docs/demo/DEMO_SCRIPT.md` was rewritten for real
login: `ajgas` as the new user going into setup, then scenes for draft editing,
minimising to the floating bar, removing and adding program exercises,
switching to `ping` (separate data), and deleting a program while its history
stays, with the FK rules read from `database/Project_add_Equipment.sql`
(program_exercises CASCADE, workout_sessions.program_id SET NULL,
set_logs.program_exercise_id SET NULL, set_logs.session_id CASCADE). It notes
that DEMO_DATA.md still belongs to the old `user_id 1`. New backup
screenshots `11`–`15` in `docs/demo/screenshots/`. Lint 0 warnings, build
passes, and the bar (7/7) and program edit (7/7) browser tests passed again
after the button change.

## 2026-12-10 — Edit and delete saved programs (ProgramView)

Frontend for 8ab169d (FRONTEND_SHARED §5 and §7, option 2). `api/programs.js`
adds `addProgramExercise` (POST, no `exercise_order`), `removeProgramExercise`
(DELETE, whole program back) and `deleteProgram` (`?confirm=true`, 204).
ProgramView: each exercise has a delete button (dialog "ประวัติการฝึกของท่านี้
ยังอยู่"), each day has "+ เพิ่มท่า" (eligible list, same sheet as the logger)
that copies sets, reps, RPE and rest from an exercise of the same kind that
day (RPE sent as a JSON number, `target_weight: null`), and there is
"ลบโปรแกรม" (dialog "ลบโปรแกรมนี้? ประวัติการฝึกจะยังอยู่") back to `/programs`.
Responses replace state, and backend `detail` (409/422/404) is shown as is.
New shared `components/ConfirmDialog.jsx`, also used by PlanBuilder. Logger:
when the program of an open workout was deleted, the error page links home,
where the floating bar can finish or discard it. Checks: lint 0 warnings;
build passes; headless Chrome as `ping` on throwaway programs passed 7/7
(remove keeps the logged set in History with `program_exercise_id` null; add
copies values; removing the last exercise shows the 409 text; delete program
via dialog; the session stays in History with `program_id` null; an open
workout of a deleted program does not crash and can be discarded). All test
programs and sessions were deleted; ping's own program 2 was not touched.
Note: the backend adds a new exercise at the end of the day, after any
stretch cooldown.

## 2026-12-10 — Edit the draft program before saving

Frontend only (FRONTEND_SHARED §7, option 1; no backend change). In the
`PlanBuilder` review screen each exercise has a delete button, hidden when
the day has only one exercise left. "+ เพิ่มท่า" opens the existing
`AddExerciseSheet` with `GET /exercises/eligible`, searchable by name or
muscle group. A new exercise copies sets, reps, RPE and rest from the last
exercise of the same kind on that day, with `target_weight: null`. Normal
exercises go before the stretch cooldown and stretches go at the end, so a
new curl does not get the stretch's 2×1. `exercise_order` is renumbered
1, 2, 3, … per day after every edit and again before `POST /programs`; the
body keeps exactly the preview's keys. After a manual edit, "สุ่มใหม่" or a
day-type change asks before replacing the draft, and cancel keeps it.
Checks: lint 0 warnings; build passes; headless Chrome as `ping` passed 7/7
(remove and renumber, add via search, last exercise cannot be removed,
confirm/cancel for shuffle and day type, regenerate without asking when
unedited, real save with orders 1..n per day accepted with 201). The test
programs (3, 4) were deleted. The local backend needed a restart to serve
8ab169d's program routes.

## 2026-12-10 — Active workout bar: built, tested and fixed

Checked person 1's `feat/active-workout-bar`. `npm run lint` found one
unused import (`updateActiveWorkout` in Logger.jsx), now removed: 0 warnings.
`npm run build` passes. Headless Chrome (390 px) logged in as `ping` and
`ajgas` against the real backend and passed 7/7: ⌄ goes home and shows the
bar with a running clock; tapping the bar reopens the logger with its sets;
START again (same or another day) returns to the open workout with the
"ยังมี workout นี้ที่ยังไม่จบ" note and creates no new session; ✕ on a card
with no sets hides it, "แสดงอีกครั้ง" brings it back, and ✕ on a card with
sets asks first and then deletes them; the bar and skipped cards survive a
refresh; ✕ on the bar then finish goes to `/history/:id`, and discard removes
the session; another account does not see the bar. One fix: discarding from
the bar while History was open left the deleted session in the list, so
`App.jsx` now keys the page on the active workout and the page reloads its
data. Test sessions 18–23 were deleted. There were no console errors.

## 2026-12-10 — Minimise a running workout; remove exercises while logging

Frontend only; no API or schema change. New `lib/activeWorkout.js` remembers
the open workout per account in localStorage (session id, program/day,
title, start time, skipped/added exercises). New `components/ActiveWorkoutBar.jsx`:
floating bar above the bottom menu on every page with the elapsed time; tap to
return to the logger, ✕ to finish (PATCH end_time; no sets → delete) or
discard. Logger: the ⌄ button now goes home and leaves the workout open
(`end_time` stays null); pressing START while a workout is open returns to it
instead of creating a second session; each exercise card has ✕ to drop it from
this workout only (asks first and deletes its sets if any; the saved program
is unchanged; "แสดงอีกครั้ง" restores skipped ones). `Elapsed` moved into
ActiveWorkoutBar for reuse. **Not run yet**: this machine has no Node.js, so
no build/lint/browser check was done.

## 2026-12-10 — Frontend uses the real login (persons 2+3)

Follows FRONTEND_SHARED.md §5.0. `api/client.js` sends `Authorization: Bearer
<token>` on every request; any 401 (except `/auth/login`) clears the stored
session and goes to `/login`. `api/auth.js` is now `login(username, password)`
and `getMe()`. `lib/auth.js` stores `{token, user_id, username, name}` and
clears the setup draft when the account changes. The Login page takes a
username and password only (no register, no demo fallback). After login it
calls `GET /profile`: 404 goes to `/setup`, 200 goes to `/`. The top bar and
Settings show the account name. `docs/team/AUTH_REQUEST.md` is superseded.
Lint and build pass.

## 2026-12-10 — Login gate, one-question setup wizard and new logger (persons 2+3 merged)

At the user's request the frontend work of persons 2 and 3 is now one flow,
designed with the ui-ux-pro-max skill guidance (progress bar, back/skip on
every step, numeric keyboards, prefilled previous values, loading/success
states) while keeping the agreed sport v2 colours and fonts (`index.css`
unchanged). **Login:** every page needs a browser session (`lib/auth.js`,
`localStorage`); `/login` calls `POST /auth/login|register`, which the backend
does not have yet, so it shows "ระบบบัญชียังไม่เปิดใช้" and a demo-account
button; the proposed contract for person 1 is `docs/team/AUTH_REQUEST.md`.
Register → `/setup`. **Setup wizard** (`pages/Setup.jsx`,
`components/setup/*`): one question per screen — nickname, gender, birth year,
height, weight, 5 levels, location (gym / home with / without equipment →
preset equipment), equipment, 5 goals, focus (≤3), days, minutes, split style,
stretch (only with Yoga Mat), Squat/Bench records chosen by equipment — then
PATCH `/profile` (incl. name/gender/birth_date/height_cm), PATCH
`/user-equipment` (diff only), POST `/body-measurements` (only when the weight
changed), preview with `focus`/`stretch`/`records`, a "YOUR PLAN" card, an
adjust screen (day type, reshuffle) and POST `/programs`. Body type, body fat
and target weight are not asked (FRONTEND_SHARED §7 says not to).
`/programs/new` reuses the program steps. Dashboard redirects to `/setup` when
there is no profile. New `/settings` (summary, weigh-in, redo setup, logout);
`/onboarding` redirects there. **Logger** (full screen): opening it from START
creates the session at once (guarded against StrictMode double effects,
`sessionId` put in the URL); per exercise a SET / ครั้งก่อน / KG / REPS / RPE / ✓
table, ✓ with empty cells uses the previous session's values, tap a saved row
to edit (PATCH) or delete (204), "+ เพิ่ม set", rest bar (+15 s), add
exercises from the eligible library (ad hoc sets, `program_exercise_id` null),
"เสร็จ" (empty session → keep or discard), "ทิ้งการฝึกนี้" with confirmation.
`pages/Onboarding.jsx` and `pages/NewProgram.jsx` are no longer routed but were
left in place for the team to decide. `lib/labels.js` gained the new
levels/goals and focus suffixes; ProgramView got the keyed-reset fix.
Checks actually run on person 3's machine (backend restarted after pulling
c175f75): `npm run lint` 0 warnings/errors; `npm run build` passed; headless
Chrome (390 px) clicked the whole flow and passed 27/27 — login redirect,
register → no-API message → demo → wizard; the write requests of the wizard
(profile, equipment, weight, save program) were intercepted and their bodies
checked so the demo database was not changed, while preview and the logger
used the real backend: one session per START, previous-session column,
✓ with empty cells, rest bar, edit, delete then max+1, ad hoc exercise,
reload without duplicate, finish, empty-finish discard, logout, no console
errors. A rapid-tap bug in the −/+ buttons was found and fixed. Test sessions
were deleted; session 9 (2026-12-10 00:10, no sets) was not created by these
tests as far as known and was left for the user. Not yet clicked by a person.

## 2026-12-10 — Workout Logger, History, demo data and demo script (person 3)

New `src/api/sessions.js` (the 8 session routes), `src/lib/workoutLog.js`
(set form parsing: empty field = not sent/null, never 0; numbers sent as JSON
numbers; next `set_number` = max + 1; PATCH sends only changed fields; volume,
duration, time helpers), `components/SetFields.jsx` and
`components/SetLogList.jsx` (logged sets with edit and inline-confirmed delete).
Pages: **Logger** `/logger?programId=&day=&sessionId=` shows only that day's
exercises with targets (`target_weight` null → "ครั้งแรก — เลือกน้ำหนักเอง");
START sends `POST /sessions` with local `localDate()`/`localDateTime()` and
puts `sessionId` in the URL so a refresh reloads instead of creating a second
session; each exercise card has its saved sets, X/target count, an input row
prefilled from the previous set, a rest countdown after each save
(`sticky bottom-20`), 409 → "set ที่ X ของท่านี้มีอยู่แล้ว" and reload;
"จบการฝึก" PATCHes `end_time` and opens the detail page. Logging without a
program is not supported (the page says so). **History** `/history` lists
sessions with program name and time/duration, with loading, error and empty
states. **SessionDetail** `/history/:sessionId` groups sets by exercise, shows
set count, volume (weighted sets only, labelled) and duration, edits/deletes
sets, "ฝึกต่อ" back to the logger, and deletes the session only after a
`<dialog>` ("ลบถาวร กู้คืนไม่ได้") with `?confirm=true`. Person 2's pages,
`App.jsx`, `index.css`, `backend/` and SQL files were not changed.
Demo: program 1 was generated (`split: auto`) and saved through the API, and
`docs/demo/seed_demo_sessions.mjs` (API only, refuses to duplicate) created
simulated sessions 2–6 (75 sets, +2 kg in the second round); documented in
`docs/demo/DEMO_DATA.md`, with `DEMO_SCRIPT.md`, `SLIDES.md` (focus on
`workout_sessions`, `set_logs` and the Session API) and backup screenshots in
`docs/demo/screenshots/`.
Checks actually run on person 3's machine against the real backend at
127.0.0.1:8000 through the Vite proxy: `npm run build` passed; `npm run lint`
0 errors (1 existing warning in `ProgramView.jsx`); a Node script using the
real `api/*.js` and `lib/workoutLog.js` passed 19/19 (local times without
offset, empty weight stored as null, 409 duplicate, 422 string weight, 422
delete without confirm, partial PATCH, 204 deletes, max+1 after deleting a
middle set, end_time); headless Chrome driven through DevTools clicked the
pages and passed 21/21 (START creates exactly one session, reload creates no
duplicate, prefill, rest timer, Thai validation, edit, delete set then next
number 3, finish → detail, dialog cancel keeps the session, confirm deletes
it, NOT FOUND page, 409 message with reload, empty history via an intercepted
empty response, no console errors). All test sessions (1, 7, 8) were deleted
through the API. MySQL was not queried directly (data checked through GET
routes). Not yet tested by a person clicking in a browser.

## 2026-12-10 — Delete programs, add/remove exercises in saved programs

No schema change. `backend/programs.py`: `DELETE /programs/{id}?confirm=true`
(one DELETE; FKs cascade `program_exercises` and set session/set links to
NULL so history stays), `POST /programs/{id}/exercises` (appends to the end of
a day; same availability check as create, now shared as `check_available`) and
`DELETE /programs/{id}/exercises/{program_exercise_id}` (409 for the last
exercise). Draft editing before save needs no backend change; steps for
person 2 in FRONTEND_SHARED.md §5 and §7. 94 unit tests pass (5 new). Live run
on the local DB as `ping`: add 201, removing a logged exercise kept its set
(program_exercise_id NULL), deleting the program removed its exercises and set
the session's program_id to NULL; all test rows were removed afterwards.

## 2026-12-10 — Demo login with two accounts

No schema change. `backend/seed_users.py` upserts `ajgas` and `ping` into
`users` (username in `email`, PBKDF2 hash in `password_hash`; team steps in
docs/team/LOGIN_SETUP.md). New `backend/auth.py` (hashing + signed 12 h
tokens, stdlib only) and `backend/auth_api.py` (`POST /auth/login`,
`GET /auth/me`). `demo_user_id` → `current_user_id(request, connection)`
everywhere: no/invalid token → 401 before any SQL; the user is then confirmed
by `SELECT ... WHERE user_id = :user_id` (FOR UPDATE on writes). Swagger shows
an Authorize button. Tests: 89 unit tests pass (new test_auth.py); the four
disposable MySQL verify runners pass after giving them a fixture token and
expecting 401 instead of 404 for a deleted user. Live check on the local DB:
both accounts log in, first visit `GET /profile` → 404, a profile created for
ajgas is not visible to ping; the test profile was deleted afterwards.
Frontend steps: FRONTEND_SHARED.md §5.0.

## 2026-12-10 — Profile body stats, nickname, more levels/goals, weight history

No schema change. `PATCH/GET /profile` add `gender`, `birth_date`,
`height_cm` (existing `user_profiles` columns) and `name` (`users.name`,
updated in the same transaction). New `fitness_level` values `Novice`/`Expert`
and goals `Maintain weight` (3×8–12 RPE 7, 120 s) / `Lose fat and build
muscle` (3×8–10 RPE 8, 150 s) — prescription numbers are Claude's defaults,
for the owner to tune. Novice skips Very High Fatigue lifts like Beginner.
`focus_area` falls back to `Focus: …` when goal + focus would exceed
VARCHAR(50). New `backend/body.py`: `GET/POST /body-measurements` (insert-only
history in `body_measurements`). Docs: BACKEND_SPEC.md 2026-12-10 update,
FRONTEND_SHARED.md §5. 80 unit tests pass; disposable `verify_profile_mysql`
passed 7/7; live check on the local demo DB passed and the demo data was
restored afterwards (test weight row deleted).

## 2026-12-10 — Generator: focus muscles, stretch cooldown, lift records

`POST /programs/generate/preview` accepts three optional onboarding answers
(not stored): `focus` (≤3 of Chest/Back/Shoulders/Biceps/Triceps/Legs/Core; each
fitting group gets an extra slot after the two main lifts, and `focus_area`
becomes e.g. `Build muscle +Biceps`), `stretch` (one stretch per day, 2×1 hold,
only if the user owns a stretch's equipment, i.e. Yoga Mat) and `records`
(≤10 best sets; Epley 1RM → starting `target_weight` for rep_max at target RPE,
rounded down to 0.5 kg; recorded exercises are preferred). No schema or SQL
change: the same three read-only SELECTs. Contract in FRONTEND_SHARED.md §7.
71 unit tests pass; live preview against local MySQL returned 200 and wrote
nothing.
## 2026-12-09 — Theme rules for person 3 (person 2)

Added section 4.1 "ธีมและหน้าตา" to `docs/team/FRONTEND_SHARED.md`, which
person 3's agent reads through `AGENTS.md`: run `npm install` after pulling;
use only the theme colour classes from `src/index.css` (table of which class
for what, no raw Tailwind palette colours); `font-display` for headings and
big numbers without bold/italic; square corners, no icon tiles, lucide icons;
START-only start button; no made-up numbers; the bottom menu and `main`
padding from `App.jsx`, so pages must not put `fixed bottom-0` over the menu;
the shared `lib/` helpers and `ProgramStatusBadge`; and ask person 2 before
changing `index.css` or the bars in `App.jsx`. Docs only; no code changed.

## 2026-12-09 — "Sport v2" look (person 2)

From design mock-ups the user picked the dark "sport" direction; after trying a
"v3" that followed the ui-ux-pro-max guidance (orange, Barlow Condensed) the
user preferred "v2", kept with v3's fixes. `src/index.css` holds the theme in one
place as Tailwind `@theme` tokens (`bg-ink`, `bg-surface`, `border-line`,
`text-fg`/`text-muted`/`text-subtle`, `bg-brand` lime #D4FF3A for actions and
the selected item, `bg-done` white for finished, `text-danger`,
`font-display`), with a dark base and a reduced-motion rule; `index.html`
loads Anton (display, one weight) and Kanit from Google Fonts. The top nav,
Onboarding, Programs, NewProgram, Program View and Dashboard use these tokens
(square corners, no icon tiles, big Anton English headings with the Thai title
under them). Dashboard shows the next day of the current program as a large
slanted title with a faint day number behind it (next day = this week's
sessions of that program, modulo its days), a weekly goal bar (this week's
sessions out of `days_per_week`, done white, next lime, with the number and
text, not colour alone), the first three exercises and a START button to the
logger, then the latest workout and a one-line profile summary. Program View
shows one day at a time with 01/02/… day tabs and one START button for the
selected day. No streak or PR is shown, since there is no data for them yet.
The main menu moved to a fixed bottom bar on every screen size (หน้าหลัก ·
โปรแกรม · ประวัติ · ตั้งค่า, icon above label, lime underline under the current
page, iPhone safe-area padding); the top bar keeps only the WRKT/ logo, and
`main` leaves 7rem at the bottom so the bar never covers content.
Person 3's pages pick up the colours, fonts and both bars from `App.jsx` and the tokens.
Checks actually run: `npm run build` passed and the built CSS contains the
theme and arbitrary classes; a script found no unused icon imports (lint is
still blocked by Smart App Control); computed contrast of the text tokens on
their backgrounds is 5.8:1 or higher; the dev server served the changed files;
through the proxy the current program (id 2, Push/Pull/Legs/Push) with 0
sessions gives next day 1, "PUSH". Not yet checked in a browser.

## 2026-12-09 — Review fixes (person 2)

Fixed three bugs found by a code review of `feat/onboarding`:
`api/client.js` now shows the "เชื่อมต่อ backend ไม่ได้ … พอร์ต 8000" hint
when the Vite proxy answers a 5xx without JSON (what it does while the backend
is stopped), not only on a network error; Onboarding now requires every
profile field in edit mode too, so clearing the minutes and saving shows an
error instead of silently keeping the old value; NewProgram shows the "ไปที่
หน้าตั้งค่า" link for every 422/404 from preview (such as "สไตล์นี้ต้องเล่น
อย่างน้อย 3 วัน/สัปดาห์"), not only when the text mentions equipment or profile.
Checks actually run: `npm run build` passed; the client was run in Node with
faked responses: an empty 500 and a network error gave the port-8000 hint,
while a JSON 503 and a 422 kept the backend's message. Not run against a
stopped backend.
Browser test (user-reported, 2026-12-09): the user clicked through the Step 6
flow in a browser (Dashboard → Onboarding → Programs → style → draft → save →
start workout) after these fixes and reported that everything passed.
## 2026-12-09 — Dashboard (person 2, Step 5)

`/` loads the profile, `GET /programs` and `GET /sessions` separately, so one
failing part shows its own error and the rest still appear. No profile (404)
→ a "เริ่มต้นใช้งาน" card linking to `/onboarding`. Otherwise it shows the
current program (the first `ACTIVE` one in the newest-first list) with its
days and a "ดูตารางฝึก" link, or a "สร้างโปรแกรมใหม่" button when there is
none; the latest workout (first `GET /sessions` item, date in Thai) with a link
to `/history/<id>`, or a hint when there is none; and a profile summary
(level, goal, days/week, minutes, location) with an edit link. `GET /sessions`
is called through `api()` in the page, because `api/sessions.js` belongs to
person 3. Added the level and location Thai labels to `src/lib/labels.js`.
Checks actually run: `npm run build` passed; the dev server served the page;
through the proxy profile, programs and sessions each returned 200; with two
active programs on this machine (ids 1 and 2) the newest, id 2, is the one
picked; sessions is empty here, so the "no workout yet" text is what shows.
Program 2 was created by the user clicking "ใช้ตารางนี้" on `/programs/new` in a
browser (user-reported), so that save path works from the page itself.
Not yet checked: this Dashboard in a browser, and the no-profile card.
## 2026-12-09 — Program View page (person 2, Step 4)

`/programs/:programId` loads `GET /programs/{id}` and `GET /exercises`, groups
exercises by `day_order` into "วันที่ N" cards sorted by `exercise_order`, and
adds the Thai day name from `program_type` only when its count matches the
number of days. Each exercise shows its name, muscle group, sets × reps, target
RPE, rest ("1 นาที 30 วินาที") and target weight (`null` → "ครั้งแรก — เลือก
น้ำหนักเอง", otherwise `Number(x)` kg). Each day has "เริ่มฝึกวันนี้", which
goes to `/logger?programId=<id>&day=<day_order>` (person 3's page). A note says
saved programs cannot be edited, with a link to `/programs/new`. 404, or 422
for a non-numeric id, shows "ไม่พบโปรแกรม" with a link back. Moved the Thai
muscle-group and goal labels to `src/lib/labels.js`, and the status badge to
`src/components/ProgramStatusBadge.jsx`, so Programs, NewProgram and Program
View share them.
Checks actually run: `npm run build` passed; the dev server served the changed
files; through the proxy test program 1 has days 1–4 whose labels came out as
ส่วนบน/ส่วนล่าง/ส่วนบน/ส่วนล่าง, its target weights are all `null`, and RPE
`"9.0"` converts to 9; `GET /programs/9999` returned 404 and
`GET /programs/abc` 422. Not yet checked in a browser.
## 2026-12-09 — New program page (person 2, Step 3.5)

`/programs/new` loads the profile (no profile → a card linking to
`/onboarding`) and offers the five play styles as cards, with "ให้ระบบเลือก
ให้" first, marked "แนะนำ" and selected; styles that need more days per week
are disabled and say how many days they need. Freestyle shows one day-type
dropdown per day (starts at `min(days_per_week, 6)` rows; add or remove between
1 and `days_per_week`). "สร้างตาราง" calls `POST /programs/generate/preview`
with `{split}` or `{days}`. The draft is shown per day with Thai exercise
names, muscle group, sets × reps, RPE and rest; each day header has a day-type
dropdown that re-requests the draft with only that day changed, "สุ่มท่าใหม่"
re-requests with the current days, the name is editable (1–100 characters),
and all buttons are disabled while a request runs. "ใช้ตารางนี้" sends
`{...program, program_name}` to `POST /programs` and opens `/programs/<id>`.
Preview errors are shown as returned, with a link to `/onboarding` when they
mention equipment or the profile; 404 `Not Found`/405 shows "ระบบสร้างโปรแกรมยัง
ไม่พร้อม". The real endpoint was available, so no mock was used.
Checks actually run (HTTP through the dev proxy, profile of 4 days):
`npm run build` passed; auto gave Upper/Lower/Upper/Lower; changing day 1 to
lower gave Legs/Core exercises on day 1; Freestyle legs/upper/legs gave
exactly that; four previews left `GET /programs` at 0; five days returned the
422 message; one test program ("ทดสอบ Step 3.5", id 1) was saved with the
page's payload and read back with all 20 exercises. Not yet checked: clicking
through the page in a browser, and the disabled styles with a 1-day profile.
`/programs/<id>` is still the Step 4 placeholder.
## 2026-12-09 — Onboarding steps, icons and nav underline (person 2)

`/onboarding` for a user without a profile is now three steps with a "ขั้นที่
1/3" counter and a progress bar (1 level and goal · 2 location, days and
minutes · 3 equipment). "ถัดไป" checks only that step's fields, "ย้อนกลับ"
keeps the answers, and everything is saved once at the last step (leaving
midway saves nothing). A user who already has a profile sees the three parts
stacked in one section with one "บันทึกการเปลี่ยนแปลง" button. Each equipment
category has a select-all / remove-all button and a picked count, for gyms that
do not have everything. Added the `lucide-react` icon package (teammates run
`npm install` once after pulling): icons in the top nav, the level, goal and
location choices, the presets and the program cards. The top nav now marks the
current page with only a purple (indigo) underline.
Checks actually run: `npm run build` passed; the running dev server served the
changed files and the icon package; the user viewed the pages in a browser and
confirmed the select-all buttons appear. `npm run lint` could not run because
Windows Smart App Control blocks oxlint's native file on this machine (not a
code error). Not yet checked: the step mode in a browser (this database
already has a profile), and the save path after these changes.
Machine note: Smart App Control also blocked SQLAlchemy's compiled file, so
this machine's `.venv` has SQLAlchemy 2.1.6 installed without compiled parts
and the other backend packages updated to `backend/requirements.txt`.
## 2026-12-08 — Programs list page (person 2, Step 3)

`/programs` lists `GET /programs` as cards (name, goal in Thai, schedule,
start date, status badge with text) that open `/programs/<id>`, with a
"สร้างโปรแกรมใหม่" button to `/programs/new`, an empty state with the same
button, and loading and error states. Added `src/lib/dayTypes.js` with the
agreed `day_type` table, so a generated `program_type` such as
`Lower/Upper/Lower` shows as Thai day names (manual names are shown as typed).
UI checked against the ui-ux-pro-max guidelines (empty state with action,
status not shown by colour alone, focus rings, 44 px targets).
Checks actually run: `npm run lint` and `npm run build` passed;
`programDayLabels` returned the expected labels for a generated type and
`null` for `Full Body`, a day-count mismatch and `null`; through the proxy
`GET /api/programs` returned 200 with an empty list on this machine, so the
empty state is what the page shows. Cards were not checked with real
programs yet, and nothing was clicked in a browser.

## 2026-12-08 — API modules and Onboarding page (person 2, Steps 1–2)

Added `src/api/profile.js`, `src/api/equipment.js` and `src/api/programs.js`
covering profile GET/PATCH, equipment, user-equipment GET/PATCH, exercises,
eligible exercises, program list/detail/create and generate preview.
`/onboarding` now has a profile form (choice buttons with Thai labels that send
the exact English values; 1–7 days; 30/45/60/90 minutes or typed) and an
equipment checklist grouped by category, with Gym (select all) and Home
(Bodyweight only) quick buttons that only tick boxes. The save button sends
only changed profile fields (all five when no profile exists), sends the
equipment difference (skipped when empty), then opens `/programs`. It blocks
saving with no equipment and shows the eligible exercise count, and shows
loading and error states.
Checks actually run on this machine: `npm run lint` and `npm run build`
passed. Through the dev-server proxy, the same API calls the page makes were
run: Gym minus 2 items gave 20 user-equipment rows, then the original
selection (1, 10, 11) was restored; an empty equipment diff and
`days_per_week = 0` both returned 422; `minutes_per_session` 45 read back as
45 and was set back to 60. Not clicked through in a browser yet.
UI review with the ui-ux-pro-max skill: errors now show under each field
plus a summary that receives focus after a failed save and links to each
field; required fields get `*` when no profile exists; buttons and inputs
have a keyboard focus ring; the typed-minutes input is at least 44 px tall;
ticked equipment is highlighted and the selected count is announced.
`npm run lint` and `npm run build` passed again after these changes.

## 2026-12-08 — Frontend setup (person 2, Step 0)

Created `frontend/` with Vite 8 + React 19 (JavaScript) + Tailwind CSS v4 +
react-router-dom. `vite.config.js` proxies `/api/*` to `http://127.0.0.1:8000`
and strips the prefix. Added `src/api/client.js` (fetch wrapper that turns
every `detail` shape into readable text, handles 204, and reports when the
backend is unreachable) and `src/lib/format.js` (`localDate`,
`localDateTime`, `toNumber`, `formatRest`, `formatDate`). `App.jsx` has a
navbar and every agreed route, including `/programs/new`. All pages are
placeholders for now: person 2's pages say TODO (คนที่ 2) and Logger, History
and SessionDetail say TODO (คนที่ 3).
Removed the scaffold's sample assets.
Checks actually run on this machine: `npm run build` passed; with the dev
server and backend running, `GET /api/health` returned `{"status":"ok"}`,
`GET /api/health/db` returned `connected`, and all 8 route paths returned 200
over HTTP. Not checked in a browser yet (no browser automation in that
session).

## 2026-12-08 — Change generator prescriptions per goal

Build muscle 3×6–8 RPE 9 rest 180 s; Lose fat 3×10–12 RPE 7 rest 120 s;
General fitness 3×12–15 RPE 7 rest 90 s. Test updated; all tests pass.

## 2026-12-08 — Pin backend dependency versions

`backend/requirements.txt` and `requirements-dev.txt` now pin the direct
dependencies to the versions verified locally, so teammates install the same
FastAPI/SQLAlchemy/PyMySQL as the tested machine. No code changed; unit tests
pass.

## 2026-12-08 — Fix next set_number rule in team plan

Person 3's logger rule used "number of sets + 1". After a middle set is deleted
(sets 1, 2, 3 then delete 2) that gives 3, which already exists, so the backend
returns 409. PERSON3_LOGGER_DEMO.md and FRONTEND_SHARED.md now say highest
`set_number` for that `program_exercise_id` + 1 (1 if none), with a JS example.
Documentation only; no code or tests changed.

## 2026-12-08 — Program generator preview endpoint

Added `POST /programs/generate/preview` (`backend/generate_api.py`, router in
`main.py`) and the remaining rule logic in `backend/generator.py`: exercise
filtering (no stretches, no 1-rep timed holds, no Very High Fatigue for
Beginner), sets/reps/RPE/rest by goal, exercises per day from minutes
(÷12, 3–8), slot-based picking by muscle group (compound first, rotation across
same-type days) and a draft whose `program` is a valid `POST /programs` body.
Database use is read-only on one connection: demo user, profile, and eligible
exercises (visible + selected equipment + not `excluded`). Nothing is written;
saving stays with the existing transactional `POST /programs`. No schema change.
Validation: isolated suite 67 tests OK (16 generator tests, including
`ProgramCreate` acceptance of the draft and no transaction opened by preview).
Real local MySQL (in-process HTTP, read-only): auto, Freestyle
lower/upper/lower, push_pull_legs and upper_lower returned 200 with seed
exercises; program count stayed 0 before/after. Save through POST /programs
against real MySQL was not run. Team doc: response `split` echoes the request.

## 2026-12-07 — Generator step 1: day pattern selection

Added `backend/generator.py` (pure logic, no HTTP/database) with
`choose_days(split, days_per_week, custom_days)` implementing the agreed day
tables in docs/team/FRONTEND_SHARED.md section 7, plus 6 isolated tests in
`backend/tests/test_generator.py`. Review cleanup: valid styles come from
`MIN_DAYS` only (removed the duplicate `SPLITS` list). Not yet wired to an
endpoint; exercise filtering, prescriptions and selection follow.
Validation: full isolated suite run on this machine, 57 tests OK.

## 2026-12-07 — Generator contract: training style, draft preview, Freestyle

Person 1 approved the generator design and it is recorded in
docs/team/FRONTEND_SHARED.md section 7. Users choose a training style
(auto, full body, upper/lower, push/pull/legs) or Freestyle per-day types.
`POST /programs/generate/preview` returns an unsaved draft shaped as the
existing `POST /programs` body. Users may change day types or reshuffle, then
save through the existing `POST /programs`. Auto uses Push/Pull/Legs/Upper/Lower
for 5 days and Push/Pull/Legs twice for 6–7 days. The day pattern is stored in
`program_type` (for example `Lower/Upper/Lower`), so no schema change is needed.
Styles needing more weekly days are disabled in the UI and return 422.
Editing saved programs, per-exercise swaps and the body-part split are deferred.
Person 2's plan gains the `/programs/new` page; person 3's demo script is updated.
Documentation only: the endpoint is not implemented yet and no tests were run.

## 2026-12-07 — Team plan for the 1–2 day demo

Added `docs/team/` work plans so persons 2 and 3 (and their agents) can build
the frontend in parallel with person 1's rule-based Program Generator:
FRONTEND_SHARED.md (scope, setup, file ownership, routes, API cheat sheet,
pitfalls, git workflow, timeline), PERSON2_ONBOARDING_PROGRAM.md (Vite + React +
Tailwind setup, Onboarding, Program View, Dashboard) and PERSON3_LOGGER_DEMO.md
(Workout Logger, History, demo data, script/slides). AGENTS.md links the plan.
Decisions recorded: rule-based generation for the demo with AI as a later
upgrade; Vite + React + Tailwind; Gym preselects all equipment and the user
may deselect. The `POST /programs/generate` contract is a draft pending
person 1's confirmation. Documentation only: no code, API, schema or database
change and no tests run.

## 2026-11-05 — Prepare current backend and plan for GitHub push

The user explicitly requested pushing the current project to GitHub. Prepared
the existing Task 2.3–2.5 modules, tests, disposable-MySQL runners, accepted
design/plan records and synchronized six-phase documentation for a commit on
main to origin (champ24m3-ui/workout_planner). No new feature or API scope.

Fresh validation: the existing .venv isolated discovery suite passed 51 tests
(Ran 51 tests in 3.732s, OK) outside the sandbox after its Store Python target
was inaccessible inside. Fetched origin and confirmed HEAD and origin/main
had zero divergent commits before creating the publishing commit. Reviewed
candidate paths/credential patterns; the flagged setup password was a
documented placeholder. .env, .venv and local test reports remain ignored and
untracked. Checked candidate whitespace and both original SQL hashes.
No new MySQL/provider/network-API/browser acceptance is claimed; earlier
database checks retain their historical scope. GitHub push success must be
verified against the resulting remote commit, not inferred from this entry.

## 2026-11-05 — Restore the original six phases with AI details

The user supplied the original six-phase plan and selected retaining it with
AI details. Restored 26 numbered tasks plus the separate Mini E2E checkpoint
in ROADMAP.md; mapped existing WL-AI-1–7 references into the canonical tasks
instead of counting them as additional tasks. Preserved Statistics (3.4),
RPE/RIR Auto-regulation (3.5), React + Tailwind, API Integration (4.5), full
testing and the Beginner → generate → train/log → adapt demo. Added proposed
responsibility/acceptance details, explicit missing decisions and the gap
between the signup flow and current demo-only identity. Provider/model,
training/statistics/progression rules and later API contracts remain open.

Updated README.md, PROJECT_SPEC.md, BACKEND_SPEC.md and CODING_RULES.md for
consistency. Earlier source/local acceptance evidence and uncommitted work
are preserved. Phase 3–6 implementation and Mini E2E remain not started.

Validation: static checks of phase/task counts, AI mapping, local Markdown
file/section targets, changed-file whitespace and both baseline SQL hashes.
No runtime/provider/browser/MySQL checks were run for this documentation work;
no new implementation or acceptance result is established. No application code,
dependencies, local environment, SQL/schema/seed or database data was changed.
No commit/push or next feature was performed.

## 2026-11-04 — Complete Task 2.5 Session & Set Log API for local demo

Implemented all eight approved Session routes in backend/sessions.py with
backend/session_models.py input/response contracts; registered the router in
backend/main.py. Users may record live, retrospectively or with mixed entry,
edit saved headers/sets after training, delete one set or permanently delete an
owned session with literal confirm=true. Deletion cascades only that session's
sets; original programs remain. New actual_weight uses kg, new times are explicit
Asia/Bangkok wall values with seconds. No schema, seed, existing contract,
credential, dependency, environment, frontend, AI or later-feature changes.

Added backend/tests/test_sessions.py and backend/verify_session_mysql.py. Updated
README/backend README, AGENTS, PROJECT_SPEC, BACKEND_SPEC, ROADMAP, CODING_RULES,
DATABASE, DATA_DICTIONARY, TEAM_SETUP and the Session design/plan/ledger. Preserved
earlier uncommitted work; no commit/push performed.

Actual validation with the existing .venv outside the sandbox (sandbox access
to Store Python was denied): 12 new HTTP tests first failed for missing routes;
the final complete isolated suite passed 51 tests, including 13 Session tests.
The eight-table synthetic MySQL 8.0.46 runner passed 18 checks for actual
persistence, ownership/associations, planned/ad hoc keys, decimals/null/defaults,
partial edits, time rules, equipment-independent history, scoped/cascading
deletes, rollback after actual INSERT/UPDATE/DELETE with injected errors, and
coordinated duplicate/nonoverlapping appends, edits and delete/append in both orders.
Latest saved report swp_session_test_1f60d92f90a945ccbac3114639847160.json records
passed true, no failures/errors, owned fixture removed and all 11 source table
schema/data hashes unchanged. Both SQL copies retain the baseline SHA-256.

Added a failing real-MySQL regression before fixing new-reference writes through
a legacy foreign-program header. Independent review then identified one Important
legacy-unlink repair issue and no Critical/Minor issues; a new isolated regression
failed before the localized fix. Final 51-test isolated and 18-check MySQL runs
passed with legacy child/result preservation. Reviewer independently ran the
earlier 12 Session HTTP tests, inspected saved MySQL evidence, and did not run
the final fix or MySQL again; final fix acceptance is the executed regressions.
No network/browser, actual outage/failed commit, frontend dialog or production
acceptance is claimed. Task 2.5 is complete within the approved local demo scope.

## 2026-11-04 — Approve Task 2.5 design and prepare implementation plan

The user approved the Session & Set Log design, including its proposed detailed
routes, kg/local-time conventions, incremental/batch writes, edits, individual-set
deletion and confirmed permanent session deletion. Marked the design approved,
added docs/superpowers/plans/2026-11-04-session-set-log-api.md and updated ROADMAP
and BACKEND_SPEC. Planned native implementation preserves the existing dirty
checkout, machine-local environment, schema and seed; no scope expansion.

Validation: inspected existing program HTTP/model/runner conventions; self-reviewed
plan coverage, interfaces and failure cases. No application code or database
changes or new runtime pass are established by plan preparation.

## 2026-11-04 — Draft Task 2.5 Session & Set Log API scope

The user requested both during-workout and post-workout entry, permitted editing
saved results and selected permanent session deletion with confirmation. Added
docs/superpowers/specs/2026-11-04-session-set-log-api-design.md and linked the draft
from ROADMAP.md and BACKEND_SPEC.md. The draft distinguishes confirmed needs from
proposals for routes, kg, local times, individual-set deletion, duplicate/reference
rules and future UI confirmation. Detailed design approval remains pending.

Validation for this documentation work: source/schema and existing-contract
inspection, independent builder review (no important unanswered questions),
changed Markdown whitespace, local link targets and
original SQL SHA-256 checks. No application code, runtime test, database write,
credential, environment, dependency, schema or seed change. Existing uncommitted
work is preserved; Task 2.5 implementation and runtime validation are not started.

## 2026-11-04 — Complete Task 2.4 manual Program API for local demo

Implemented POST /programs and list/detail GETs in backend/programs.py and
registered the router in backend/main.py. User approved the detailed design and
native execution plan. Added exact-decimal JSON parsing scoped to this router,
strict input/date/precision checks, owner and equipment/visibility checks,
atomic header/prescription insertion, default/null preservation and joined
readback. New loads use kg; unknown loads remain null; legacy units unverified.
No generation, edit/delete, Task 2.5, authentication, schema or seed changes.

Added backend/tests/test_programs.py and backend/verify_program_mysql.py. Updated
README.md, backend/README.md, AGENTS.md, BACKEND_SPEC.md, PROJECT_SPEC.md,
ROADMAP.md, CODING_RULES.md, DATABASE.md, DATA_DICTIONARY.md, TEAM_SETUP.md and
the design/plan/progress documents for accepted scope and evidence. Prior
uncommitted Task 2.3/AI changes were preserved; no commit/push was performed.

Validation directly executed with the existing .venv: new HTTP tests first
failed for missing routes; full isolated discovery then passed 36 tests (10
new program tests). Eleven real-MySQL/in-process HTTP checks passed on MySQL
8.0.46 in an owned six-table synthetic fixture, covering persistence, exact
decimals/nulls, owner scoping, visibility/compatibility, input rejection,
legacy/empty reads, rollback after real INSERTs with injected errors, concurrent
creates, and equipment changes racing creation in both orders. Saved local
report swp_program_test_80a9cdf91db642b4bc21ebc6f7434d42.json records passed true,
fixture removed and all 11 compared source tables/schema unchanged. Both SQL
copies retain the baseline SHA-256. No network/browser, actual server outage,
failed-commit, AI or production acceptance is claimed. Final independent code
review found two important issues: decimal parser exceptions on extreme
exponents and inaccurate numeric request OpenAPI schemas. Added two regression
tests, observed both fail before fixes, then fixed both. The final full isolated
suite passed 38 tests (12 program tests). No deferred minor findings remain.
These parser/schema-only fixes did not alter database queries/transactions;
the earlier 11-check MySQL evidence retains its stated scope. Review details
are recorded in the execution ledger.

## 2026-11-04 — Record design approval and prepare Task 2.4 implementation plan

The user approved the detailed manual Program API design. Marked the design
approved, added docs/superpowers/plans/2026-11-04-program-api.md with contract,
atomic-write, isolated/real-MySQL and review tasks, and updated ROADMAP.md and
BACKEND_SPEC.md. Execution-method selection and plan review are pending.

Actual validation: the existing .venv unittest discovery passed all 26 tests
outside the sandbox after the sandbox attempt failed to access Store Python.
These validate existing code only, not Task 2.4. Reviewed plan coverage, changed
Markdown whitespace, local link targets and baseline SQL hashes. No Program API
code, database write or Task 2.4 runtime acceptance is claimed.

## 2026-11-04 — Draft Task 2.4 manual Program API contract

The user selected manual program creation, list and detail reads, the existing
demo identity, equipment-compatible prescriptions, and kg for target_weight.
Generation, edits and deletes are deferred. Added
docs/superpowers/specs/2026-11-04-program-api-design.md with proposed detailed
contracts, atomic persistence, ownership/visibility, null/decimal rules and a
validation plan. Updated BACKEND_SPEC.md and ROADMAP.md to distinguish the
confirmed high-level scope from proposed details pending user approval.

Validation: reviewed existing program DDL, current demo/equipment source and
documentation; checked the changed Markdown whitespace and local link targets.
No Program API code, runtime test, database write or completion claim is included.
Prior uncommitted work is retained. Task 2.4 implementation and Task 2.5 remain
not started.

## 2026-10-31 — Complete Task 2.3 local demo Equipment & Exercise API

Implemented GET /equipment, GET/PATCH /user-equipment, GET /exercises and
GET /exercises/eligible using the existing demo lookup. The user approved
multi-item addition/removal lists in one atomic PATCH, preserving unmentioned
links. Repeated additions/absent removals are no-ops; duplicates, overlapping
lists, unknown IDs and malformed input reject the whole request. Exercise reads
limit visibility to system/own rows, with explicit equipment matching for eligible
rows. Bodyweight is not implicit. No schema/seed/Profile contract, .env, dependency
or environment changes; no custom writes, preferences, AI or later API tasks.

Added backend/equipment.py, backend/tests/test_equipment.py and
backend/verify_equipment_mysql.py; registered the router in backend/main.py.
Updated README.md, backend/README.md, AGENTS.md, docs/BACKEND_SPEC.md,
docs/PROJECT_SPEC.md, docs/ROADMAP.md, docs/CODING_RULES.md, docs/DATABASE.md,
docs/DATA_DICTIONARY.md, docs/TEAM_SETUP.md and this changelog for the contract,
usage, evidence and current status. Existing 2026-10-25 AI-planning changes in
the working tree were retained. Historical validation entries remain historical.

Validation directly run by Codex in the existing .venv (Python 3.13.14):
unittest discovery passed 26 tests, including 8 new equipment tests; the new
disposable MySQL runner passed 10 checks on MySQL 8.0.46. Real-MySQL checks
include multi-item changes, visibility/compatibility, nullable fields, invalid
input, preservation, idempotency, missing user, empty selections, rollback after
actual DELETE/INSERT execution with injected application errors, and overlapping
requests. Report swp_equipment_test_1959c48d65e44e24a4220272271d68e7.json records
fixture cleanup and unchanged compared source schema/seed/demo-profile/all-user
equipment data. Both original SQL copies retain baseline SHA-256. Also reviewed
diff/whitespace, Markdown targets and consistency of current status statements.

Task 2.3 is complete for local demo scope. These are fake-database and real-MySQL
in-process HTTP checks, without new Uvicorn/network/browser/production acceptance.
The MySQL fixture uses synthetic data and four exact baseline table definitions;
it does not re-import or certify all 301 seed rows. Task 2.4–2.5 and later stages
remain not started. No real server outage/failed-commit pass is claimed.

## 2026-10-25 — Add AI-assisted workout program design to the plan

At the user's request, added AI-assisted analysis of user data and personalized
workout program design under Workout Logic. Added WL-AI-1 through WL-AI-7 for
requirements/evaluation, input preparation, provider integration, backend
validation, persistence/UI integration, failure/usage handling, and acceptance.
All AI tasks remain Not started. Gemini is a candidate; provider/model, free-tier
suitability, budget, data handling, training rules, API contracts, and review/save
behavior require agreement before implementation.

Changed README.md, docs/PROJECT_SPEC.md, docs/ROADMAP.md,
docs/BACKEND_SPEC.md, and docs/CHANGELOG.md. Recorded dependencies on equipment,
program, and conditional history APIs, along with frontend/integration/testing
and deployment follow-up. Existing task numbers and acceptance evidence remain
unchanged; Tasks 2.3–2.5 are not started.

Validation: static diff/whitespace review, local Markdown file/section link
checks in the changed documents, AI task/status consistency checks, and
SHA-256 comparison of both original SQL copies against the recorded baseline.
No application code, dependencies, local .env, schema, seed, or live data was
changed. No runtime tests, real AI requests, or program-quality/safety acceptance
were performed; adding a plan does not establish an implementation pass.

## 2026-10-24 — Prepare GitHub repository and teammate handoff

Retained existing backend source, tests, requirements, both identical SQL copies,
and project documents for the repository at champ24m3-ui/workout_planner.
Added AGENTS.md and CLAUDE.md to direct coding assistants to shared rules, and
docs/TEAM_SETUP.md with Windows clone/setup, per-machine .env/venv/MySQL,
database reset boundaries, existing verification commands, and branch/PR workflow.
Updated README.md with the current repository tree and handoff links,
backend/README.md with new-clone instructions, docs/ROADMAP.md with this
documentation milestone, and .gitignore for machine-specific editor/OS files.

Validation scope: static checks of included paths, local Markdown link targets,
ignored secrets/local artifacts, and unchanged SHA-256 of both SQL copies.
No application source, requirements, local .env, virtual environment, schema,
seed or live database data was changed. No runtime tests, database imports,
package installations or new-machine validation were performed for this
documentation/repository handoff. Dependencies remain unpinned. Tasks 2.3–2.5
remain not started; prior local acceptance evidence is preserved, and generated
test reports remain local/ignored rather than being published.

## 2026-10-20 — Complete Task 2.2 local demo acceptance

The user supplied a successful backend.verify_profile_mysql result: passed true,
tests_run 7, test_checks_passed true, no failed/error tests, test database
removed, and source schema/seed/demo unchanged. Codex independently read the
matching saved JSON at backend/test-results/
swp_profile_test_36c3f3b5752b4878ab6f52491e5b0705.json and verified those fields.
Codex did not execute Python or repeat the MySQL tests.

This closes the pending missing-user/profile creation, preservation of hidden
fields/another user's profile, post-write fault-injected INSERT/UPDATE rollback,
invalid-write, and overlapping first-creation checks. Together with the prior
18-test isolated summary and directly checked live HTTP GET/PATCH/readback,
Task 2.2 is complete for the agreed local demo scope. The test database was
removed by the user-run command and compared source data was unchanged.
Real server outage/commit-failure behavior, production authentication, and full
application acceptance are not claimed. Tasks 2.3–2.5 remain not started.

Updated README.md, backend/README.md, PROJECT_SPEC.md, BACKEND_SPEC.md,
ROADMAP.md, DATABASE.md, DATA_DICTIONARY.md, and CODING_RULES.md to close stale
pending status while preserving historical evidence. Checked report fields,
current-state consistency, and local Markdown links. No application code,
credentials, environment, schema, seed, or live profile data changed in this turn.

## 2026-10-20 — Prepare isolated MySQL checks for remaining Task 2.2 acceptance

The user authorized continuation of the remaining missing-record, rollback,
and concurrent-creation verification. Added backend/verify_profile_mysql.py:
it creates an owned random-name test database, loads only the exact baseline
users/user_profiles definitions, requires InnoDB, and runs seven in-process
HTTP tests with real MySQL. Tests include creation/missing-user behavior,
hidden-field and other-user preservation, rollback after injected errors
following real INSERT/UPDATE, invalid writes, and overlapping first creation.

The runner never executes the baseline reset or seeds. It compares source
schema/equipment/exercise/demo hashes before/after, drops only its newly created
database, and saves sanitized JSON under backend/test-results/. Added that
generated-report directory to .gitignore. Updated README.md, backend/README.md,
ROADMAP.md, and BACKEND_SPEC.md with the command, scope, cleanup behavior,
required database privileges, and evidence limits. Application code, local
credentials, original SQL, virtual environment, and live demo data are unchanged.

Verification: static review of fixture SQL extraction, test count, cleanup
ownership guard, source SQL hashes, documentation links, and unchanged live
demo availability. Attempted the new runner via the existing .venv; Python
could not start (`Access is denied`). MySQL Shell discovery did not provide a
usable alternative runner. No temporary test database was created by these
attempts, and no new acceptance pass is claimed. Actual seven-check JSON output
is still needed; Task 2.2 acceptance remains pending for these checks.

## 2026-10-20 — Set demo session duration to 60 minutes as requested

The user explicitly requested 60 minutes per workout session. Codex sent live
PATCH /profile with only `{"minutes_per_session":60}` and then GET /profile.
Both responses showed 60 minutes; profile/user IDs 1/1, Beginner, Build muscle,
Home, and days_per_week 4 were unchanged from the pre-update GET. The current
demo availability is 4 days/week, 60 minutes/session.

Updated README.md, backend/README.md, BACKEND_SPEC.md, and ROADMAP.md to record
the verified value and remove the pending duration-clarification item. Verified
the live API response and unchanged other returned fields, and checked local
Markdown link targets. This was an authorized demo profile data update; no
application code, schema, master seed, credentials, or environment changes.
The earlier unexpected duration change remains unexplained; separate creation,
database rollback, and concurrency checks remain pending. No unittest rerun
was needed for this data/documentation-only update.

## 2026-10-20 — Verify live partial update, readback, and invalid-value rejection

The user supplied the generated PATCH curl with only `days_per_week: 4`,
resolving the missing-payload question. Reviewed backend/profile.py and main.py:
PATCH builds its write from explicitly supplied, allowlisted fields only.

Codex directly reached the running local HTTP API. Initial GET returned
profile/user IDs 1/1, Beginner, Build muscle, Home, 4 days, and 1 minute.
PATCHing only days to 5 and a subsequent GET both returned 5 days/1 minute;
all other returned fields matched the initial response. PATCH days 8 returned
422; subsequent GET matched the prior response. In a finally block, restored
days to 4 and confirmed final GET exactly matched the initial response.

This directly validates the local live partial update/readback and invalid-value
rejection paths. It does not independently inspect MySQL, hidden profile fields,
database rollback, missing-record creation, or concurrent requests. The earlier
60-to-1-minute change was not reproduced and cannot be attributed from available
evidence. Duration remains 1 pending clarification; no automatic correction was
made. No code/schema/seed/credential changes were needed. The demo's days were
temporarily changed for the check and restored to their starting value.

Updated README.md, backend/README.md, PROJECT_SPEC.md, BACKEND_SPEC.md,
ROADMAP.md, DATABASE.md, DATA_DICTIONARY.md, and CODING_RULES.md with live-check
results and remaining limits. Checked local Markdown links and current-state
wording. Tasks 2.3–2.5 remain not started.

## 2026-10-20 — Record PATCH 200 with duration change requiring clarification

The user supplied PATCH /profile HTTP 200 with profile/user IDs 1/1, Beginner,
Build muscle, Home, days_per_week 4, and minutes_per_session 1. The earlier GET
showed days_per_week 3 and minutes_per_session 60. The suggested PATCH body
contained only days_per_week, but the actual executed payload has not been
supplied. Record the successful response without claiming preservation of
omitted fields or diagnosing an API defect. Exact request payload and subsequent
GET readback remain needed. Updated ROADMAP.md with this evidence limit;
Task 2.2 live acceptance remains pending. No code or live data was changed by
Codex; this was a documentation update based on user-supplied output only.

## 2026-10-20 — Record successful live GET /profile

After reporting successful server/Swagger access, the user supplied HTTP 200
and this response from GET /profile:

```json
{
  "profile_id": 1,
  "user_id": 1,
  "fitness_level": "Beginner",
  "primary_goal": "Build muscle",
  "workout_location": "Home",
  "days_per_week": 3,
  "minutes_per_session": 60
}
```

This confirms the local live demo-profile read path from user-supplied output;
Codex did not execute the request or directly inspect MySQL. These observed IDs
are not implementation constants. Together with the prior 18-test OK summary,
this advances Task 2.2 validation, while PATCH/write persistence, invalid-write
preservation, and isolated-database creation/rollback/concurrency checks remain
pending. Tasks 2.3–2.5 remain not started.

Updated README.md, backend/README.md, PROJECT_SPEC.md, ROADMAP.md,
BACKEND_SPEC.md, DATABASE.md, DATA_DICTIONARY.md, and CODING_RULES.md to reflect
the live GET evidence and remaining write checks. Verification here: reviewed
the supplied response, searched current documentation status, and checked local
Markdown link targets. No code, credentials, schema, seed, or live data changed.

## 2026-10-20 — Record successful isolated foundation/profile suite

The user supplied the discovery summary `Ran 18 tests in 0.974s` followed by
`OK`, matching the 7 foundation and 11 profile test methods in source. Record
the isolated suite as passed from this user-supplied summary. No per-test log
was supplied and Codex did not execute Python. The prior interpreter failure
remains historical; it no longer means the user's isolated suite is untested.

Updated README.md, backend/README.md, PROJECT_SPEC.md, BACKEND_SPEC.md,
ROADMAP.md, DATABASE.md, DATA_DICTIONARY.md, and CODING_RULES.md to distinguish
isolated-suite success from pending real Profile API HTTP/MySQL validation.
Task 2.2 live acceptance still needs read/write persistence and appropriate
isolated-database missing-record, rollback, and concurrency checks. Tasks
2.3–2.5 remain not started. No code, credentials, environment, schema, seed,
or live data was changed. Verification here: source test-count comparison,
documentation consistency search, and local Markdown link checks only.

## 2026-10-20 — Implement Task 2.2 demo Profile API; runtime validation pending

The user confirmed demo identity (`demo@gmail.com`), GET/PATCH `/profile`,
the five editable fields and their allowed values, and full first creation
when the existing demo user has no profile. Added `backend/profile.py` and
registered its router in `backend/main.py`. Responses include profile/user IDs
and the five fields; no account secrets or unrelated profile fields are exposed.

GET is read-only. PATCH preserves omitted/other fields, rejects unknown keys,
empty bodies, explicit nulls, invalid enums and noninteger/out-of-range values,
and requires all five fields for creation. It resolves the demo user by email,
uses bound SQL values and allowlisted columns, locks the user during a single
write transaction, validates readback before commit, and sanitizes SQL errors.
No login, caller-selected user, automatic account creation, schema change,
seed reset, or Task 2.3 work is included.

Added `backend/tests/test_profile.py` with isolated HTTP/fake-database tests for
approved values, validation, partial writes, missing records, demo scoping,
transaction context cleanup, and query/commit errors. Updated README.md,
backend/README.md, PROJECT_SPEC.md, BACKEND_SPEC.md, ROADMAP.md, DATABASE.md,
DATA_DICTIONARY.md, and CODING_RULES.md with current status, the approved
contract, evidence limits, or manual validation instructions.

Verification: reviewed schema/SQL and code, checked Markdown links, status
consistency, and unchanged SQL source hashes. Attempted
`.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v`, but
the interpreter could not start: its Store Python target returned
`Access is denied`. No tests passed in this session and no real Profile API
HTTP/MySQL persistence, rollback, or concurrency checks were run. Task 2.2
implementation is delivered with runtime acceptance pending. Existing Task 2.1
results do not validate the new routes. Credentials, virtual environment,
database schema, seed files, and live data were not changed by this session.

## 2026-10-20 — Clarify final application goal and synchronize documentation

Updated README.md, PROJECT_SPEC.md, and ROADMAP.md to state that the final goal
is a complete user-facing application and record the intended development path:
Database → Backend API → Workout Logic → Frontend Application → Integration →
Testing → Demo/Deployment. Added planned outcomes and current status for the
later stages without claiming implementation or assigning new phase numbers.

Corrected stale current-state statements in PROJECT_SPEC.md, DATABASE.md,
DATA_DICTIONARY.md, and CODING_RULES.md to reflect recorded local Task 2.1
completion while keeping Tasks 2.2–2.5 not started. Clarified the original
Phase 1 review limits in ROADMAP.md and the documentation maintenance rule in
CODING_RULES.md, explicitly including documentation-only tasks and consistency
checks before handoff. This entry also records the application-goal update
that was initially delivered without a changelog entry.

Verification: static review of the changed Markdown, exact development-path
checks in the three goal documents, local Markdown link checks, and a search
for obsolete current-state Phase 2 statements. Historical changelog entries and
explicitly labeled original backend planning records are retained. No runtime
tests were run; no application code, credentials, environment, schema, or data
was changed. Existing validation evidence and its limits remain unchanged.

## 2026-10-18 — Close Task 2.1 local acceptance from user-run tests

The user reported that the instructed unittest discovery command returned `OK`.
Together with the earlier reported live-check pass and supplied real Uvicorn
HTTP 200 responses, this completes Task 2.1 within the local foundation scope.
Full unittest/live-check logs were not supplied; Codex did not execute Python.
Updated current status in README, backend README, ROADMAP and BACKEND_SPEC.
No application code, `.env`, virtual environment, schema or data was changed.
Tasks 2.2–2.5 remain not started. Historical entries below retain their earlier
evidence limits. No production, browser or domain API acceptance is claimed.

## 2026-10-18 — User supplied live HTTP/MySQL success evidence

After dependency setup in VS Code CMD, the user reported the live verification
command returned true; full JSON output was not supplied. The user subsequently
provided curl output from Uvicorn: `/health` returned HTTP 200 with
`{"status":"ok"}` at 15:23:46 GMT; `/health/db` returned HTTP 200 with
`{"status":"ok","database":"connected"}` at 15:24:13 GMT. These establish
successful real local HTTP and MySQL connectivity from the user's environment.

Updated README, backend README, ROADMAP and BACKEND_SPEC with that evidence.
Isolated config/failure/cleanup tests have no supplied result and remain pending.
Codex did not execute Python, alter `.env` or `.venv`, or change database structure
or data. Tasks 2.2–2.5 remain not started.

## 2026-10-18 — Align TestClient dependency with installed Starlette

Inspected installed package files without executing Python: FastAPI 0.145.0,
Starlette 1.8.0. Starlette TestClient prefers `httpx2`, with deprecated `httpx`
fallback; neither client's dist-info directory was present during inspection.
The user's live-check traceback stopped on that missing optional dependency,
before reaching configuration or MySQL. Changed `requirements-dev.txt` to
`httpx2`, consistent with the installed source and official Starlette TestClient
documentation. Updated backend run commands to use the existing root `.venv`.
No Python was executed, no packages installed by this session, and no `.env`,
virtual environment, database structure or data was modified. Runtime recheck
must be performed through the user's VS Code CMD.

## 2026-10-18 — Task 2.1 backend implementation; validation pending

Added `backend/config.py`, `database.py`, `main.py`, package markers, placeholder
`.env.example`, runtime/dev requirements, isolated foundation tests, a read-only
`verify_live.py` command, and backend setup instructions. Expanded `.gitignore`
for local Python artifacts. Preserved the user-filled `backend/.env` unchanged.

Implemented `GET /health` and `GET /health/db`, explicit configuration checks,
literal special-character passwords through `URL.create`, bounded connection/pool
waits, connection cleanup and engine disposal. Database health failures return a
generic 503 without raw driver errors. No schema, seed, or Task 2.2 API changes.

Verification: inspected source and interpreter discovery only. Store Python 3.13
was found through the registry; execution returned `Access is denied` and neither
`python` nor `py` was available on PATH. No virtual environment, dependency install,
automated test run, Uvicorn startup, or live database check was completed. The user
reports SQL T01–T14 passed; this is not an independently repeated result. Updated
README, ROADMAP and BACKEND_SPEC to distinguish implementation from acceptance.

## 2026-10-18 — Documentation baseline after Phase 1 SQL

Created README.md and seven documents under docs/ from the final uploaded `Project_add_Equipment.sql`. Included an unchanged source copy under database/ for reproducibility.

Recorded the final observed state: 11 tables, 22 equipment master rows, 301 system exercises, embedded Task 1.4 demo setup, and embedded Task 1.5 T01–T14 plus inspection queries. Documented exact nullability, defaults, constraints, relationships, all equipment values, all exercise tuples, and 14 reference mappings.

Static checks verified source counts, seed-name uniqueness, equipment lookup resolution, positive ordered rep ranges, and demo equipment eligibility (Bodyweight 43, Dumbbell 49, total 92). No SQL was executed against MySQL. No database or seed data was changed. No backend code was created, reused, run, or credited as complete.

Phase 1 Tasks 1.1–1.5 are complete in source; runtime acceptance is unverified. Phase 2 and Tasks 2.1–2.5 are Not started and will begin from a clean baseline when separately requested.

Source SHA-256: `6b9459a2169880d535137d1b0c563bd558c00fcc5b3c4839553cd89702db36a1`.

## Historical boundary

The source describes itself as V1 / CLEAN VERSION. Earlier discussion mentions equipment corrections, but the supplied file does not establish a reliable chronological migration history. This changelog records the final state rather than inventing prior releases or migration dates. Preserve mappings as supplied, including Bodyweight mappings for some weighted movements and the current Svend Press / Meadows Row / Weighted Crunch choices.

## Future entries

For each implemented task, add its date, scope, concrete changes, affected files, actual validation, and unresolved limitations. Update ROADMAP.md only when supported by implementation and evidence. Keep planned work separate from delivered changes.
