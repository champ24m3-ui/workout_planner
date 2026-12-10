"""POST /programs/generate/preview: read-only SQL, then the pure generator.

Database work is only three SELECTs on one read connection. Nothing is written:
the user saves the returned draft through the existing POST /programs, which
inserts programs + program_exercises in one transaction.
"""

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from backend.generator import GeneratorError, build_draft
from backend.profile import current_user_id, database_unavailable


DayType = Literal["full_body", "upper", "lower", "push", "pull", "legs"]
FocusGroup = Literal["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Core"]


class LiftRecord(BaseModel):
    """The user's best recent set of one exercise, e.g. Squat 80 kg x 5."""
    model_config = ConfigDict(extra="forbid")

    exercise_id: Annotated[int, Field(strict=True, gt=0)]
    weight_kg: Annotated[float, Field(ge=0, le=999)]
    reps: Annotated[int, Field(strict=True, ge=1, le=20)]


class GenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    split: Literal["auto", "full_body", "upper_lower", "push_pull_legs"] = "auto"
    days: Annotated[list[DayType], Field(min_length=1, max_length=7)] | None = None
    # Onboarding answers used only to shape this draft; none of them is stored by preview.
    focus: Annotated[list[FocusGroup], Field(max_length=3)] = []
    stretch: bool = False
    records: Annotated[list[LiftRecord], Field(max_length=10)] = []


# 1) The settings the rules need, from user_profiles (one row per user), plus the latest
#    body weight from body_measurements (correlated subquery) for first-session loads.
PROFILE_SQL = text(
    "SELECT p.fitness_level, p.primary_goal, p.days_per_week, p.minutes_per_session, "
    "p.gender, p.birth_date, p.height_cm, "
    "(SELECT b.weight_kg FROM body_measurements b WHERE b.user_id = p.user_id "
    " ORDER BY b.measured_at DESC, b.measurement_id DESC LIMIT 1) AS weight_kg "
    "FROM user_profiles p WHERE p.user_id = :user_id"
)

# 2) Exercises the user can do: visible to them (system or their own),
#    their equipment is selected in user_equipment, and not marked 'excluded'
#    in user_exercise_preferences. is_favorite = 1 when marked 'favorite'.
ELIGIBLE_SQL = text(
    "SELECT e.exercise_id, e.muscle_group, e.mechanics, e.sfr_category, "
    "e.optimal_rep_max, e.is_stretch, e.equipment_id, "
    "EXISTS (SELECT 1 FROM user_exercise_preferences f "
    "        WHERE f.user_id = :user_id AND f.exercise_id = e.exercise_id "
    "        AND f.preference_type = 'favorite') AS is_favorite "
    "FROM exercises e "
    "WHERE (e.created_by_user_id IS NULL OR e.created_by_user_id = :user_id) "
    "AND EXISTS (SELECT 1 FROM user_equipment ue "
    "            WHERE ue.user_id = :user_id AND ue.equipment_id = e.equipment_id) "
    "AND NOT EXISTS (SELECT 1 FROM user_exercise_preferences p "
    "                WHERE p.user_id = :user_id AND p.exercise_id = e.exercise_id "
    "                AND p.preference_type = 'excluded') "
    "ORDER BY e.exercise_id"
)

router = APIRouter(prefix="/programs", tags=["Program generator"])


def body_of(profile, today=None):
    """Body data for generator.starting_weight; DECIMAL columns become float."""
    today = today or date.today()
    birth = profile.get("birth_date")
    age = (today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))
           if birth else None)
    weight, height = profile.get("weight_kg"), profile.get("height_cm")
    return {"weight_kg": float(weight) if weight is not None else None,
            "height_cm": float(height) if height is not None else None,
            "age": age, "gender": profile.get("gender")}


@router.post("/generate/preview")
def generate_preview(request: Request, payload: GenerateRequest | None = None):
    payload = payload or GenerateRequest()
    try:
        # connect(), not begin(): read-only, so no transaction or locks are needed.
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)  # token -> user_id, checked in users
            profile = connection.execute(PROFILE_SQL, {"user_id": user_id}).mappings().one_or_none()
            if profile is None:
                raise HTTPException(404, "Profile not found.")
            exercises = [dict(row) for row in
                         connection.execute(ELIGIBLE_SQL, {"user_id": user_id}).mappings()]
    except SQLAlchemyError:
        raise database_unavailable() from None
    # The connection is back in the pool; the rest is plain Python.
    try:
        records = {r.exercise_id: {"weight_kg": r.weight_kg, "reps": r.reps} for r in payload.records}
        return build_draft(dict(profile), exercises, payload.split, payload.days,
                           focus=list(dict.fromkeys(payload.focus)),  # drop duplicates, keep order
                           stretch=payload.stretch, records=records, body=body_of(profile))
    except GeneratorError as error:
        raise HTTPException(422, str(error)) from None
