"""Weight suggestions for a program, from the user's last finished workout of each exercise.

Read-only: one SELECT for the program (read_program) and one for the last logged sets.
No schema change. Rules agreed with person 1 on 2026-12-10, see suggest().
"""

from decimal import ROUND_FLOOR, Decimal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import bindparam, text
from sqlalchemy.exc import SQLAlchemyError

from backend.profile import current_user_id, database_unavailable
from backend.programs import ProgramID, read_program

router = APIRouter(prefix="/programs", tags=["Demo programs"])

MAX_WEIGHT = Decimal("999.5")  # program_exercises.target_weight is DECIMAL(5,2)
HALF = Decimal("0.5")


class Suggestion(BaseModel):
    program_exercise_id: int
    exercise_id: int
    last_session_date: str
    last_weight: Decimal
    last_reps: int          # fewest reps among the sets at last_weight
    last_rpe: Decimal | None  # highest RPE among those sets; None if not logged
    change_percent: int     # +10, +5, 0, -5, -10
    suggested_weight: Decimal
    reason: str


def floor_half(value):
    return (value / HALF).to_integral_value(rounding=ROUND_FLOOR) * HALF


def suggest(weight, reps, rpe, rep_min, rep_max, target_rpe):
    """(change_percent, suggested_weight, reason) from the hardest set of last time.
    weight: the heaviest load used; reps: fewest reps at that load; rpe: highest RPE (or None).
    - RPE 10 and reps below rep_min: -10% if under 5 reps, else -5%
    - reps above rep_max and RPE 2+ below target: +10%
    - reps above rep_max, or RPE below target: +5%
    - otherwise keep the weight
    Rounded down to 0.5 kg, but always at least 0.5 kg away when changing."""
    failed = rpe is not None and rpe >= 10
    over = reps > rep_max
    light = rpe is not None and target_rpe is not None and rpe < target_rpe
    very_light = light and rpe <= target_rpe - 2

    if failed and reps < rep_min:
        percent = -10 if reps < 5 else -5
        reason = f"ทำได้ {reps} ครั้ง ต่ำกว่าเป้า {rep_min} และหมดแรง (RPE 10) → ลดน้ำหนัก"
    elif over and very_light:
        percent, reason = 10, f"ทำได้ {reps} ครั้ง เกินเป้า {rep_max} และ RPE {rpe} เบากว่าเป้ามาก → เพิ่มน้ำหนัก"
    elif over:
        percent, reason = 5, f"ทำได้ {reps} ครั้ง เกินเป้า {rep_max} → เพิ่มน้ำหนัก"
    elif light:
        percent, reason = 5, f"RPE {rpe} เบากว่าเป้า {target_rpe} → เพิ่มน้ำหนัก"
    else:
        return 0, weight, "อยู่ในเป้า → ใช้น้ำหนักเดิม"

    new = floor_half(weight * (100 + percent) / 100)
    if percent > 0:
        new = min(max(new, weight + HALF), MAX_WEIGHT)
    else:
        new = max(min(new, weight - HALF), Decimal(0))
    return percent, new, reason


# The sets of the most recent finished session (end_time set) that has a weighted set of
# that exercise; the open workout is left out because it has no end_time yet.
LAST_SETS = text(
    "SELECT sl.exercise_id, ws.session_date, sl.actual_weight, sl.actual_reps, sl.rpe "
    "FROM set_logs sl JOIN workout_sessions ws ON ws.session_id = sl.session_id "
    "WHERE ws.user_id = :user_id AND ws.end_time IS NOT NULL "
    "AND sl.exercise_id IN :ids AND sl.actual_weight > 0 "
    "AND ws.session_id = ("
    " SELECT ws2.session_id FROM workout_sessions ws2"
    " JOIN set_logs sl2 ON sl2.session_id = ws2.session_id"
    " WHERE ws2.user_id = :user_id AND ws2.end_time IS NOT NULL"
    " AND sl2.exercise_id = sl.exercise_id AND sl2.actual_weight > 0"
    " ORDER BY ws2.session_date DESC, ws2.start_time DESC, ws2.session_id DESC LIMIT 1)"
).bindparams(bindparam("ids", expanding=True))


def hardest(sets):
    """Heaviest load, the fewest reps at it, and the highest RPE logged at it."""
    weight = max(s["actual_weight"] for s in sets)
    top = [s for s in sets if s["actual_weight"] == weight]
    rpes = [s["rpe"] for s in top if s["rpe"] is not None]
    return weight, min(s["actual_reps"] for s in top), max(rpes) if rpes else None


@router.get("/{program_id}/suggestions", response_model=list[Suggestion])
def get_suggestions(program_id: ProgramID, request: Request):
    """One suggestion per program exercise that has weighted history; others are left out."""
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)
            program = read_program(connection, user_id, program_id)
            if program is None:
                raise HTTPException(404, "Program not found.")
            ids = sorted({item.exercise_id for item in program.exercises})
            last = {}
            if ids:
                for row in connection.execute(LAST_SETS, {"user_id": user_id, "ids": ids}).mappings():
                    last.setdefault(row["exercise_id"], []).append(row)
    except SQLAlchemyError:
        raise database_unavailable() from None

    result = []
    for item in program.exercises:
        sets = last.get(item.exercise_id)
        if not sets:
            continue
        weight, reps, rpe = hardest(sets)
        percent, new, reason = suggest(weight, reps, rpe, item.rep_min, item.rep_max, item.target_rpe)
        result.append(Suggestion(
            program_exercise_id=item.program_exercise_id, exercise_id=item.exercise_id,
            last_session_date=str(sets[0]["session_date"]), last_weight=weight, last_reps=reps,
            last_rpe=rpe, change_percent=percent, suggested_weight=new, reason=reason,
        ))
    return result
