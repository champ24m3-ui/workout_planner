"""Favorite / excluded exercises in user_exercise_preferences; existing table, no schema change.

The generator reads them in ELIGIBLE_SQL: excluded exercises are never picked,
favorites are picked before other exercises of the same muscle group.
"""

from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from backend.profile import current_user_id, database_unavailable
from backend.programs import ItemID

PreferenceType = Literal["favorite", "excluded"]  # same values as the table's CHECK


class PreferenceSet(BaseModel):
    model_config = ConfigDict(extra="forbid")

    preference_type: PreferenceType


class PreferenceResponse(BaseModel):
    exercise_id: int
    exercise_name: str
    muscle_group: str | None
    equipment_id: int
    preference_type: PreferenceType


router = APIRouter(prefix="/preferences", tags=["Exercise preferences"])

# Only exercises the user can see: system ones (created_by_user_id NULL) or their own.
VISIBLE = "(e.created_by_user_id IS NULL OR e.created_by_user_id = :user_id)"
PREFERENCES_SELECT = (
    "SELECT p.exercise_id, e.exercise_name, e.muscle_group, e.equipment_id, p.preference_type "
    "FROM user_exercise_preferences p JOIN exercises e ON e.exercise_id = p.exercise_id "
    f"WHERE p.user_id = :user_id AND {VISIBLE}"
)


@router.get("", response_model=list[PreferenceResponse])
def get_preferences(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)
            return [PreferenceResponse.model_validate(dict(row)) for row in connection.execute(
                text(PREFERENCES_SELECT + " ORDER BY e.muscle_group, e.exercise_name"),
                {"user_id": user_id},
            ).mappings()]
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.put("/{exercise_id}", response_model=PreferenceResponse)
def set_preference(exercise_id: ItemID, payload: PreferenceSet, request: Request):
    """One row per (user_id, exercise_id) thanks to the UNIQUE key, so the same statement
    inserts a new preference or switches favorite <-> excluded."""
    params = {"exercise_id": exercise_id}
    try:
        with request.app.state.database_engine.begin() as connection:
            params["user_id"] = current_user_id(request, connection)
            visible = connection.execute(text(
                f"SELECT 1 FROM exercises e WHERE e.exercise_id = :exercise_id AND {VISIBLE}"
            ), params).scalar_one_or_none()
            if visible is None:
                raise HTTPException(404, "Exercise not found.")
            connection.execute(text(
                "INSERT INTO user_exercise_preferences (user_id, exercise_id, preference_type) "
                "VALUES (:user_id, :exercise_id, :preference_type) "
                "ON DUPLICATE KEY UPDATE preference_type = :preference_type"
            ), {**params, "preference_type": payload.preference_type})
            return PreferenceResponse.model_validate(dict(connection.execute(
                text(PREFERENCES_SELECT + " AND p.exercise_id = :exercise_id"), params
            ).mappings().one()))
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.delete("/{exercise_id}", status_code=204, response_class=Response)
def delete_preference(exercise_id: ItemID, request: Request):
    """Back to neutral. Deleting a preference that does not exist is not an error."""
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection)
            connection.execute(text(
                "DELETE FROM user_exercise_preferences "
                "WHERE user_id = :user_id AND exercise_id = :exercise_id"
            ), {"user_id": user_id, "exercise_id": exercise_id})
        return Response(status_code=204)
    except SQLAlchemyError:
        raise database_unavailable() from None
