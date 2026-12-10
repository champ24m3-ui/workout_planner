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

# primary_goal -> rest seconds between sets (the goal only decides rest; sets/reps come from
# fitness level and training days, see prescription()).
REST_SECONDS = {
    "Build muscle": 180,
    "Lose fat": 120,
    "General fitness": 90,
    "Maintain weight": 120,
    "Lose fat and build muscle": 150,
}

# Levels 1-2, still learning technique: no Very High Fatigue lifts, no sets to failure.
CAUTIOUS_LEVELS = ("Beginner", "Novice")


def prescription(fitness_level, training_days):
    """(sets, rep_min, rep_max, target RPE) chosen by the team owner on 2026-12-10:
    levels 1-2: 3 x 8-10 at RPE 8 (two reps left);
    levels 3-5: 6-8 reps to failure (RPE 10), 2 sets when training 3+ days a week,
    3 sets when only 1-2 days (less frequency, more volume per session).
    training_days = days in the generated program, not the profile's days_per_week."""
    if fitness_level in CAUTIOUS_LEVELS:
        return 3, 8, 10, 8
    return (2 if training_days >= 3 else 3), 6, 8, 10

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
    if fitness_level in CAUTIOUS_LEVELS and exercise.get("sfr_category") == "Very High Fatigue":
        return False
    return True


# ---------------------------------------------------------------------------
# Step 3: pick exercises for each day and build the draft
# ---------------------------------------------------------------------------

FOCUS_GROUPS = ("Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Core")


def day_slots(day_type, focus):
    """Each focus group that fits this day gets one extra slot right after the two main lifts,
    so it is trained more and the last (least important) slot drops off when time runs out."""
    base = SLOTS[day_type]
    extra = [group for group in focus if group in base]
    return base[:2] + extra + base[2:]


def pick_day(day_type, pool, count, times_used, rng, focus=(), records=None):
    """Fill one day slot by slot. Prefer exercises used less in this program,
    then the user's favorites, then ones the user has a record for, then compounds."""
    records = records or {}
    chosen = []
    for group in day_slots(day_type, focus):
        if len(chosen) == count:
            break
        candidates = [e for e in pool.get(group, []) if e not in chosen]
        if not candidates:
            continue
        rng.shuffle(candidates)
        candidates.sort(key=lambda e: (times_used.get(e["exercise_id"], 0),
                                       not e.get("is_favorite"),
                                       e["exercise_id"] not in records,
                                       e.get("mechanics") != "Compound"))
        chosen.append(candidates[0])
    for exercise in chosen:
        times_used[exercise["exercise_id"]] = times_used.get(exercise["exercise_id"], 0) + 1
    return chosen


def pick_stretch(day_type, stretches, rng):
    """One stretch for a muscle the day trained; None if the user has no stretch available."""
    trained = set(SLOTS[day_type])
    matching = [e for e in stretches if e["muscle_group"] in trained] or stretches
    return rng.choice(matching) if matching else None


def working_weight(record, reps, rpe):
    """Starting load from the user's best set (weight x reps).
    Epley 1RM = w * (1 + r/30); then the load for `reps` reps leaving (10 - RPE) in reserve,
    rounded down to 0.5 kg so the first session is never heavier than the estimate."""
    one_rep_max = record["weight_kg"] * (1 + record["reps"] / 30)
    load = one_rep_max / (1 + (reps + 10 - rpe) / 30)
    return min(int(load * 2) / 2, 999.5)  # program_exercises.target_weight is DECIMAL(5,2)


# ---------------------------------------------------------------------------
# First-session load for levels 1-2 with no record (agreed with person 1, 2026-12-10).
# Estimated beginner 1RM = effective body weight x ratio, adjusted for equipment, sex
# and age; then the load for the target reps/RPE (Epley) x 0.85 for a first, technique
# session. After the exercise is logged once, GET /programs/{id}/suggestions takes over.
# ---------------------------------------------------------------------------

# Beginner male 1RM / body weight, by muscle_group and mechanics (strength-standard style).
RATIOS = {
    ("Legs", "Compound"): 0.80, ("Legs", "Isolation"): 0.35,
    ("Chest", "Compound"): 0.55, ("Chest", "Isolation"): 0.20,
    ("Back", "Compound"): 0.55, ("Back", "Isolation"): 0.25,
    ("Shoulders", "Compound"): 0.35, ("Shoulders", "Isolation"): 0.10,
    ("Biceps", "Compound"): 0.25, ("Biceps", "Isolation"): 0.25,
    ("Triceps", "Compound"): 0.25, ("Triceps", "Isolation"): 0.25,
    ("Arms", "Compound"): 0.25, ("Arms", "Isolation"): 0.25,
}  # Core, Full Body, Neck and static holds: no suggestion

# equipment_id (seed) -> (load factor vs a barbell, rounding step kg, smallest load kg).
# Dumbbell/kettlebell loads are per hand. Below the smallest load: bars (empty bar) give no
# suggestion, because the bar alone may already be too heavy; others start at the smallest load.
EQUIPMENT_LOAD = {
    2: (0.4, 1.0, 2.0),    # Dumbbell
    3: (1.0, 2.5, 20.0),   # Barbell
    4: (0.8, 2.5, 2.5),    # Cable Machine
    5: (0.9, 2.5, 2.5),    # Smith Machine
    6: (0.4, 2.0, 4.0),    # Kettlebell
    10: (1.0, 2.5, 2.5),   # Machine
    11: (1.0, 2.5, 20.0),  # Trap Bar
    17: (0.9, 2.5, 10.0),  # EZ Bar
    20: (0.6, 2.5, 2.5),   # Landmine
}  # Bodyweight, bands, TRX, mats...: no suggestion

FIRST_SESSION = 0.85
BARS = {3, 11, 17}  # Barbell, Trap Bar, EZ Bar


def effective_weight(weight_kg, height_cm):
    """Fat adds little strength: full weight up to BMI 25, a quarter of the rest."""
    if not height_cm:
        return weight_kg
    cap = 25 * (height_cm / 100) ** 2
    return weight_kg if weight_kg <= cap else cap + 0.25 * (weight_kg - cap)


def age_factor(age):
    if age is None:
        return 1.0
    if age < 18:
        return 0.8
    for limit, factor in ((30, 1.0), (40, 0.95), (50, 0.9), (60, 0.8)):
        if age < limit:
            return factor
    return 0.7


def starting_weight(body, exercise, reps, rpe):
    """First-session load in kg, or None when the formula does not fit this exercise or user.
    body: {"weight_kg", "height_cm", "age", "gender"}; gender None uses the lighter female factors."""
    ratio = RATIOS.get((exercise.get("muscle_group"), exercise.get("mechanics")))
    load = EQUIPMENT_LOAD.get(exercise.get("equipment_id"))
    if not body or not body.get("weight_kg") or ratio is None or load is None or rpe is None:
        return None
    factor, step, smallest = load
    sex = 1.0 if body.get("gender") == "Male" else (0.75 if exercise["muscle_group"] == "Legs" else 0.6)
    one_rep_max = (effective_weight(body["weight_kg"], body.get("height_cm"))
                   * ratio * factor * sex * age_factor(body.get("age")))
    kg = one_rep_max / (1 + (reps + 10 - rpe) / 30) * FIRST_SESSION
    kg = int(kg / step) * step  # round down
    if kg < smallest:
        return None if exercise["equipment_id"] in BARS else smallest
    return min(kg, 999.5)


def focus_area(goal, focus):
    """programs.focus_area is VARCHAR(50). Goal + focus, or focus alone if that is too long."""
    if not focus:
        return goal
    text = f"{goal} +{'/'.join(focus)}"
    return text if len(text) <= 50 else f"Focus: {'/'.join(focus)}"


def build_draft(profile, exercises, split="auto", custom_days=None, rng=None,
                focus=(), stretch=False, records=None, body=None):
    """Return {"split", "days", "program"}; "program" is a valid POST /programs body.
    focus: muscle groups to train more; stretch: end each day with a stretch;
    records: {exercise_id: {"weight_kg", "reps"}} best sets, used for starting loads;
    body: {"weight_kg", "height_cm", "age", "gender"} for levels 1-2 first-session loads."""
    records = records or {}
    if any(group not in FOCUS_GROUPS for group in focus):
        raise GeneratorError(f"กลุ่มกล้ามที่เน้นต้องเป็น: {', '.join(FOCUS_GROUPS)}")
    required = ("fitness_level", "primary_goal", "days_per_week", "minutes_per_session")
    if any(profile.get(name) is None for name in required):
        raise GeneratorError("กรุณาตั้งค่า profile ให้ครบก่อนสร้างโปรแกรม")
    if profile["primary_goal"] not in REST_SECONDS:
        raise GeneratorError(f"ไม่รองรับเป้าหมาย: {profile['primary_goal']}")

    days = choose_days(split, profile["days_per_week"], custom_days)
    sets, rep_min, rep_max, rpe = prescription(profile["fitness_level"], len(days))
    rest = REST_SECONDS[profile["primary_goal"]]
    count = exercises_per_day(profile["minutes_per_session"])

    pool = {}
    for exercise in exercises:
        if usable(exercise, profile["fitness_level"]):
            pool.setdefault(exercise["muscle_group"], []).append(exercise)
    stretches = [e for e in exercises if e.get("is_stretch")] if stretch else []
    if not pool:
        raise GeneratorError("ไม่มีท่าที่เล่นได้กับอุปกรณ์ที่เลือก กรุณาเลือกอุปกรณ์เพิ่ม")

    rng = rng or random.Random()
    times_used, items = {}, []
    for day_order, day_type in enumerate(days, start=1):
        chosen = pick_day(day_type, pool, count, times_used, rng, focus, records)
        if not chosen:
            raise GeneratorError(
                f"ไม่มีท่าสำหรับวัน{DAY_NAMES_TH[day_type]} (วันที่ {day_order}) "
                "กับอุปกรณ์ที่เลือก กรุณาเลือกอุปกรณ์เพิ่มหรือเปลี่ยนประเภทวัน"
            )
        for exercise_order, exercise in enumerate(chosen, start=1):
            record = records.get(exercise["exercise_id"])
            if record:  # the user's own best set wins
                weight = working_weight(record, rep_max, rpe)
            elif profile["fitness_level"] in CAUTIOUS_LEVELS:
                weight = starting_weight(body, exercise, rep_max, rpe)
            else:
                weight = None  # levels 3-5 without a record: the user picks it
            items.append({
                "exercise_id": exercise["exercise_id"], "day_order": day_order,
                "exercise_order": exercise_order, "target_sets": sets,
                "rep_min": rep_min, "rep_max": rep_max,
                "target_weight": weight,
                "target_rpe": rpe, "target_rest_seconds": rest,
            })
        cooldown = pick_stretch(day_type, stretches, rng)
        if cooldown:
            # Stretches are static holds stored as 1 rep (the seed has no duration column).
            items.append({
                "exercise_id": cooldown["exercise_id"], "day_order": day_order,
                "exercise_order": len(chosen) + 1, "target_sets": 2,
                "rep_min": 1, "rep_max": 1, "target_weight": None,
                "target_rpe": None, "target_rest_seconds": 0,
            })

    pattern = "/".join(DAY_LABELS[day] for day in days)
    return {
        "split": "custom" if custom_days is not None else split,
        "days": [{"day_order": i, "day_type": day} for i, day in enumerate(days, start=1)],
        "program": {
            "program_name": f"{pattern} {len(days)} วัน/สัปดาห์",
            "program_type": pattern,
            "focus_area": focus_area(profile["primary_goal"], focus),
            "exercises": items,
        },
    }
