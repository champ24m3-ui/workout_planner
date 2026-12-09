"""Demo equipment selections and visible exercise catalogs; existing schema only."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import bindparam, text
from sqlalchemy.exc import SQLAlchemyError

from backend.profile import current_user_id, database_unavailable


EquipmentId = Annotated[int, Field(strict=True, gt=0, le=2147483647)]
EquipmentIds = Annotated[list[EquipmentId], Field(strict=True)]


class EquipmentPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    add_equipment_ids: EquipmentIds = Field(default_factory=list)
    remove_equipment_ids: EquipmentIds = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_operations(self):
        additions, removals = self.add_equipment_ids, self.remove_equipment_ids
        if not additions and not removals:
            raise ValueError("Supply at least one equipment ID to add or remove.")
        if len(set(additions)) != len(additions) or len(set(removals)) != len(removals):
            raise ValueError("Equipment IDs must not repeat within a list.")
        if set(additions) & set(removals):
            raise ValueError("An equipment ID cannot be both added and removed.")
        return self


class EquipmentResponse(BaseModel):
    equipment_id: int
    equipment_name: str
    category: str | None


class ExerciseResponse(BaseModel):
    exercise_id: int
    exercise_name: str
    muscle_group: str | None
    mechanics: str | None
    sfr_category: str | None
    optimal_rep_min: int | None
    optimal_rep_max: int | None
    is_stretch: bool | None
    equipment_id: int
    created_by_user_id: int | None


router = APIRouter(tags=["Demo equipment and exercises"])
EQUIPMENT_SELECT = "SELECT e.equipment_id, e.equipment_name, e.category FROM equipment e"
USER_EQUIPMENT_SELECT = text(
    EQUIPMENT_SELECT + " JOIN user_equipment ue ON ue.equipment_id=e.equipment_id "
    "WHERE ue.user_id=:user_id ORDER BY e.equipment_id"
)
EXERCISE_SELECT = (
    "SELECT e.exercise_id, e.exercise_name, e.muscle_group, e.mechanics, "
    "e.sfr_category, e.optimal_rep_min, e.optimal_rep_max, e.is_stretch, "
    "e.equipment_id, e.created_by_user_id FROM exercises e "
    "WHERE (e.created_by_user_id IS NULL OR e.created_by_user_id=:user_id)"
)


def read_user_equipment(connection, user_id):
    return [EquipmentResponse.model_validate(dict(row)) for row in connection.execute(
        USER_EQUIPMENT_SELECT, {"user_id": user_id}
    ).mappings()]


@router.get("/equipment", response_model=list[EquipmentResponse])
def get_equipment(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            return [EquipmentResponse.model_validate(dict(row)) for row in connection.execute(
                text(EQUIPMENT_SELECT + " ORDER BY e.equipment_id")
            ).mappings()]
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.get("/user-equipment", response_model=list[EquipmentResponse])
def get_user_equipment(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            return read_user_equipment(connection, current_user_id(request, connection))
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.patch("/user-equipment", response_model=list[EquipmentResponse])
def patch_user_equipment(payload: EquipmentPatch, request: Request):
    requested = sorted(set(payload.add_equipment_ids + payload.remove_equipment_ids))
    try:
        with request.app.state.database_engine.begin() as connection:
            # Every writer through this endpoint locks the same parent first.
            # Requests compose their deltas rather than replacing an old snapshot.
            user_id = current_user_id(request, connection, lock=True)
            found = set(connection.execute(text(
                "SELECT equipment_id FROM equipment WHERE equipment_id IN :ids "
                "ORDER BY equipment_id FOR UPDATE"
            ).bindparams(bindparam("ids", expanding=True)), {"ids": requested}).scalars())
            missing = sorted(set(requested) - found)
            if missing:
                raise HTTPException(status_code=422, detail={
                    "message": "Unknown equipment IDs.", "equipment_ids": missing,
                })
            # Locking read sees the latest committed selection after the user
            # lock, even with MySQL's default REPEATABLE READ isolation.
            existing = set(connection.execute(text(
                "SELECT equipment_id FROM user_equipment WHERE user_id=:user_id FOR UPDATE"
            ), {"user_id": user_id}).scalars())
            if payload.remove_equipment_ids:
                connection.execute(text(
                    "DELETE FROM user_equipment WHERE user_id=:user_id AND equipment_id IN :ids"
                ).bindparams(bindparam("ids", expanding=True)), {
                    "user_id": user_id, "ids": payload.remove_equipment_ids,
                })
            additions = sorted(set(payload.add_equipment_ids) - existing)
            if additions:
                connection.execute(text(
                    "INSERT INTO user_equipment (user_id,equipment_id) VALUES (:user_id,:equipment_id)"
                ), [{"user_id": user_id, "equipment_id": value} for value in additions])
            response = read_user_equipment(connection, user_id)
        return response
    except SQLAlchemyError:
        raise database_unavailable() from None


def read_exercises(request, *, eligible):
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)
            query = EXERCISE_SELECT
            if eligible:
                query += (
                    " AND EXISTS (SELECT 1 FROM user_equipment ue "
                    "WHERE ue.user_id=:user_id AND ue.equipment_id=e.equipment_id)"
                )
            return [ExerciseResponse.model_validate(dict(row)) for row in connection.execute(
                text(query + " ORDER BY e.exercise_id"), {"user_id": user_id}
            ).mappings()]
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.get("/exercises", response_model=list[ExerciseResponse])
def get_exercises(request: Request):
    return read_exercises(request, eligible=False)


@router.get("/exercises/eligible", response_model=list[ExerciseResponse])
def get_eligible_exercises(request: Request):
    return read_exercises(request, eligible=True)
