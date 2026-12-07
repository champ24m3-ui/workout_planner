"""Rule-based program generator: pure logic only, no HTTP and no database.

The endpoint loads data from MySQL, calls these functions, and returns the
result. Keeping the rules here makes them easy to test and to replace later
(for example with an AI step) without touching the HTTP or database code.
"""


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
