"""Rule-based program generator: pure logic only, no HTTP and no database.

The endpoint loads data from MySQL, calls these functions, and returns the
result. Keeping the rules here makes them easy to test and to replace later
(for example with an AI step) without touching the HTTP or database code.
"""

import random


class GeneratorError(ValueError):
    """A request the rules cannot satisfy; the message is shown to the user."""


# ---------------------------------------------------------------------------
# Step 1: choose the day pattern
# ---------------------------------------------------------------------------

DAY_TYPES = ("full_body", "upper", "lower", "push", "pull", "legs")

# Every valid style and the fewest weekly days it needs. Fewer days returns an error.
MIN_DAYS = {"auto": 1, "full_body": 1, "upper_lower": 2, "push_pull_legs": 3}

# Recommended pattern for each number of days (used by "auto").
AUTO_PATTERNS = {
    1: ["full_body"],
    2: ["full_body", "full_body"],
    3: ["full_body", "full_body", "full_body"],
    4: ["upper", "lower", "upper", "lower"],
    5: ["push", "pull", "legs", "upper", "lower"],
    6: ["push", "pull", "legs", "push", "pull", "legs"],
}

# Cycles that repeat until the requested number of days is filled.
CYCLES = {
    "full_body": ["full_body"],
    "upper_lower": ["upper", "lower"],
    "push_pull_legs": ["push", "pull", "legs"],
}

MAX_TRAINING_DAYS = 6  # 7 days per week still gets one rest day.


def choose_days(split, days_per_week, custom_days=None):
    """Return the list of day types, e.g. ["upper", "lower", "upper"].

    custom_days (Freestyle or an edited draft) wins over split when given.
    """
    if custom_days is not None:
        if not 1 <= len(custom_days) <= days_per_week:
            raise GeneratorError(
                f"จำนวนวันต้องอยู่ระหว่าง 1 ถึง {days_per_week} วัน (ตามที่ตั้งไว้ใน profile)"
            )
        unknown = [day for day in custom_days if day not in DAY_TYPES]
        if unknown:
            raise GeneratorError(f"ไม่รู้จักประเภทวัน: {', '.join(map(str, unknown))}")
        return list(custom_days)

    if split not in MIN_DAYS:
        raise GeneratorError(f"ไม่รู้จักสไตล์การเล่น: {split}")
    if days_per_week < MIN_DAYS[split]:
        raise GeneratorError(
            f"สไตล์นี้ต้องเล่นอย่างน้อย {MIN_DAYS[split]} วัน/สัปดาห์"
        )

    days = min(days_per_week, MAX_TRAINING_DAYS)
    if split == "auto":
        return list(AUTO_PATTERNS[days])
    cycle = CYCLES[split]
    return [cycle[i % len(cycle)] for i in range(days)]


# ---------------------------------------------------------------------------
# Step 2: filter exercises, sets/reps/rest, exercises per day
# ---------------------------------------------------------------------------

# Muscle group wanted at each exercise position of a day (seed muscle_group values).
SLOTS = {
    "full_body": ["Legs", "Chest", "Back", "Shoulders", "Core", "Legs", "Chest", "Back"],
    "upper": ["Chest", "Back", "Shoulders", "Chest", "Back", "Biceps", "Triceps", "Shoulders"],
    "lower": ["Legs", "Legs", "Core", "Legs", "Legs", "Core", "Legs", "Core"],
    "push": ["Chest", "Shoulders", "Chest", "Triceps", "Shoulders", "Triceps", "Chest", "Shoulders"],
    "pull": ["Back", "Back", "Biceps", "Back", "Biceps", "Back", "Biceps", "Back"],
    "legs": ["Legs", "Legs", "Legs", "Core", "Legs", "Core", "Legs", "Core"],
}
DAY_LABELS = {"full_body": "Full", "upper": "Upper", "lower": "Lower",
              "push": "Push", "pull": "Pull", "legs": "Legs"}
DAY_NAMES_TH = {"full_body": "ทั้งตัว", "upper": "ส่วนบน", "lower": "ส่วนล่าง",
                "push": "ดัน", "pull": "ดึง", "legs": "ขา"}

# primary_goal -> (sets, rep_min, rep_max, target RPE, rest seconds)
PRESCRIPTIONS = {
    "Build muscle": (3, 6, 8, 9, 180),
    "Lose fat": (3, 10, 12, 7, 120),
    "General fitness": (3, 12, 15, 7, 90),
}

MINUTES_PER_EXERCISE = 12
MIN_EXERCISES, MAX_EXERCISES = 3, 8


def exercises_per_day(minutes_per_session):
    return max(MIN_EXERCISES, min(MAX_EXERCISES, minutes_per_session // MINUTES_PER_EXERCISE))


def usable(exercise, fitness_level):
    """Drop stretches, timed/distance holds (rep range 1-1) and, for beginners, very hard lifts."""
    if exercise.get("is_stretch"):
        return False
    if exercise.get("optimal_rep_max") is not None and exercise["optimal_rep_max"] <= 1:
        return False
    if fitness_level == "Beginner" and exercise.get("sfr_category") == "Very High Fatigue":
        return False
    return True


# ---------------------------------------------------------------------------
# Step 3: pick exercises for each day and build the draft
# ---------------------------------------------------------------------------

def pick_day(day_type, pool, count, times_used, rng):
    """Fill one day slot by slot. Prefer exercises used less in this program, then compounds."""
    chosen = []
    for group in SLOTS[day_type]:
        if len(chosen) == count:
            break
        candidates = [e for e in pool.get(group, []) if e not in chosen]
        if not candidates:
            continue
        rng.shuffle(candidates)
        candidates.sort(key=lambda e: (times_used.get(e["exercise_id"], 0),
                                       e.get("mechanics") != "Compound"))
        chosen.append(candidates[0])
    for exercise in chosen:
        times_used[exercise["exercise_id"]] = times_used.get(exercise["exercise_id"], 0) + 1
    return chosen


def build_draft(profile, exercises, split="auto", custom_days=None, rng=None):
    """Return {"split", "days", "program"}; "program" is a valid POST /programs body."""
    required = ("fitness_level", "primary_goal", "days_per_week", "minutes_per_session")
    if any(profile.get(name) is None for name in required):
        raise GeneratorError("กรุณาตั้งค่า profile ให้ครบก่อนสร้างโปรแกรม")
    if profile["primary_goal"] not in PRESCRIPTIONS:
        raise GeneratorError(f"ไม่รองรับเป้าหมาย: {profile['primary_goal']}")

    days = choose_days(split, profile["days_per_week"], custom_days)
    sets, rep_min, rep_max, rpe, rest = PRESCRIPTIONS[profile["primary_goal"]]
    count = exercises_per_day(profile["minutes_per_session"])

    pool = {}
    for exercise in exercises:
        if usable(exercise, profile["fitness_level"]):
            pool.setdefault(exercise["muscle_group"], []).append(exercise)
    if not pool:
        raise GeneratorError("ไม่มีท่าที่เล่นได้กับอุปกรณ์ที่เลือก กรุณาเลือกอุปกรณ์เพิ่ม")

    rng = rng or random.Random()
    times_used, items = {}, []
    for day_order, day_type in enumerate(days, start=1):
        chosen = pick_day(day_type, pool, count, times_used, rng)
        if not chosen:
            raise GeneratorError(
                f"ไม่มีท่าสำหรับวัน{DAY_NAMES_TH[day_type]} (วันที่ {day_order}) "
                "กับอุปกรณ์ที่เลือก กรุณาเลือกอุปกรณ์เพิ่มหรือเปลี่ยนประเภทวัน"
            )
        for exercise_order, exercise in enumerate(chosen, start=1):
            items.append({
                "exercise_id": exercise["exercise_id"], "day_order": day_order,
                "exercise_order": exercise_order, "target_sets": sets,
                "rep_min": rep_min, "rep_max": rep_max,
                "target_weight": None,  # first load unknown: the user picks it
                "target_rpe": rpe, "target_rest_seconds": rest,
            })

    pattern = "/".join(DAY_LABELS[day] for day in days)
    return {
        "split": "custom" if custom_days is not None else split,
        "days": [{"day_order": i, "day_type": day} for i, day in enumerate(days, start=1)],
        "program": {
            "program_name": f"{pattern} {len(days)} วัน/สัปดาห์",
            "program_type": pattern,
            "focus_area": profile["primary_goal"],
            "exercises": items,
        },
    }
