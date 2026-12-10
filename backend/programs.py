"""Programs of the logged-in user: create, read, delete, and add/remove exercises (no schema change)."""

import json
import re
from datetime import date
from decimal import Decimal, DecimalException
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, WithJsonSchema, model_validator
from sqlalchemy import bindparam, text
from sqlalchemy.exc import SQLAlchemyError

from backend.profile import current_user_id, database_unavailable


class ExactJSONRoute(APIRoute):
    """Keep decimal JSON tokens exact, without changing other routers' parsing."""

    def get_route_handler(self):
        original = super().get_route_handler()

        async def handler(request: Request):
            if request.method == "POST":
                try:
                    request._json = json.loads(await request.body(), parse_float=Decimal,
                                               parse_constant=reject_constant)
                except (ValueError, UnicodeError, DecimalException, RecursionError):
                    raise HTTPException(422, "Invalid JSON body.") from None
            try:
                return await original(request)
            except RequestValidationError as error:
                # Decimal/nonfinite inputs and validator contexts need not be
                # echoed; keep errors JSON-safe and avoid exposing request data.
                return JSONResponse(status_code=422, content={"detail": [
                    {"type": item["type"], "loc": list(item["loc"]), "msg": item["msg"]}
                    for item in error.errors()
                ]})

        return handler


def reject_constant(value):
    raise ValueError("Nonfinite JSON number.")


def decimal_number(value):
    if isinstance(value, bool) or not isinstance(value, (int, Decimal)):
        raise ValueError("Supply a JSON number, not a string or boolean.")
    return value


def calendar_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("Use YYYY-MM-DD.")
    result = date.fromisoformat(value)
    if result.year < 1000:
        raise ValueError("Date must be between 1000-01-01 and 9999-12-31.")
    return result


def path_integer(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]+", value):
        raise ValueError("Use a positive integer program ID.")
    return int(value)


PositiveInt = Annotated[int, Field(strict=True, gt=0, le=2147483647)]
Rest = Annotated[int, Field(strict=True, ge=0, le=2147483647)]
Weight = Annotated[Decimal, BeforeValidator(decimal_number),
                   Field(ge=0, le=Decimal("999.99"), max_digits=5, decimal_places=2, allow_inf_nan=False),
                   WithJsonSchema({"type": "number", "minimum": 0, "maximum": 999.99,
                                   "multipleOf": 0.01}, mode="validation")]
Effort = Annotated[Decimal, BeforeValidator(decimal_number),
                   Field(ge=1, le=10, max_digits=3, decimal_places=1, allow_inf_nan=False),
                   WithJsonSchema({"type": "number", "minimum": 1, "maximum": 10,
                                   "multipleOf": 0.1}, mode="validation")]
CalendarDate = Annotated[date, BeforeValidator(calendar_date)]


class ExerciseAdd(BaseModel):
    """One exercise added to a saved program; the server picks exercise_order (end of that day)."""
    model_config = ConfigDict(extra="forbid")

    exercise_id: PositiveInt
    day_order: PositiveInt
    target_sets: PositiveInt
    rep_min: PositiveInt
    rep_max: PositiveInt
    target_weight: Weight | None = None
    target_rpe: Effort | None = None
    target_rest_seconds: Rest | None = None

    @model_validator(mode="after")
    def rep_range(self):
        if self.rep_max < self.rep_min:
            raise ValueError("rep_max must be at least rep_min.")
        return self


class PrescriptionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exercise_id: PositiveInt
    day_order: PositiveInt
    exercise_order: PositiveInt
    target_sets: PositiveInt
    rep_min: PositiveInt
    rep_max: PositiveInt
    target_weight: Weight | None = None
    target_rpe: Effort | None = None
    target_rest_seconds: Rest | None = None

    @model_validator(mode="after")
    def rep_range(self):
        if self.rep_max < self.rep_min:
            raise ValueError("rep_max must be at least rep_min.")
        return self


class ProgramCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    program_name: Annotated[str, Field(strict=True, min_length=1, max_length=100)]
    focus_area: Annotated[str, Field(strict=True, max_length=50)] | None = None
    program_type: Annotated[str, Field(strict=True, max_length=50)] | None = None
    start_date: CalendarDate | None = None
    end_date: CalendarDate | None = None
    status: Annotated[str, Field(strict=True, max_length=20)] | None = None
    exercises: Annotated[list[PrescriptionCreate], Field(min_length=1, strict=True)]

    @model_validator(mode="before")
    @classmethod
    def trim_name(cls, value):
        if isinstance(value, dict) and isinstance(value.get("program_name"), str):
            value = {**value, "program_name": value["program_name"].strip()}
        return value

    @model_validator(mode="after")
    def dates_and_positions(self):
        if self.start_date is not None and self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("end_date must not precede start_date.")
        positions = [(item.day_order, item.exercise_order) for item in self.exercises]
        if len(set(positions)) != len(positions):
            raise ValueError("Day/exercise positions must not repeat.")
        return self


class ProgramHeader(BaseModel):
    program_id: int
    user_id: int
    program_name: str
    focus_area: str | None
    program_type: str | None
    start_date: date | None
    end_date: date | None
    status: str | None


class PrescriptionResponse(BaseModel):
    program_exercise_id: int
    program_id: int
    exercise_id: int
    day_order: int
    exercise_order: int
    target_sets: int
    rep_min: int
    rep_max: int
    target_weight: Decimal | None
    target_rpe: Decimal | None
    target_rest_seconds: int | None


class ProgramDetail(ProgramHeader):
    exercises: list[PrescriptionResponse]


router = APIRouter(prefix="/programs", tags=["Demo programs"], route_class=ExactJSONRoute)
HEADER_COLUMNS = ("program_id", "user_id", "program_name", "focus_area", "program_type",
                  "start_date", "end_date", "status")
HEADER_SELECT = ", ".join("p." + name for name in HEADER_COLUMNS)
DETAIL_SELECT = text(
    "SELECT " + HEADER_SELECT + ", pe.program_exercise_id, pe.exercise_id, pe.day_order, "
    "pe.exercise_order, pe.target_sets, pe.rep_min, pe.rep_max, pe.target_weight, "
    "pe.target_rpe, pe.target_rest_seconds FROM programs p LEFT JOIN program_exercises pe "
    "ON pe.program_id=p.program_id WHERE p.user_id=:user_id AND p.program_id=:program_id "
    "ORDER BY pe.day_order, pe.exercise_order"
)


def read_program(connection, user_id: int, program_id: int) -> ProgramDetail | None:
    rows = list(connection.execute(DETAIL_SELECT, {
        "user_id": user_id, "program_id": program_id,
    }).mappings())
    if not rows:
        return None
    header = {name: rows[0][name] for name in HEADER_COLUMNS}
    items = [PrescriptionResponse.model_validate({**dict(row), "program_id": program_id})
             for row in rows if row["program_exercise_id"] is not None]
    return ProgramDetail(**header, exercises=items)


@router.get("", response_model=list[ProgramHeader])
def get_programs(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)
            return [ProgramHeader.model_validate(dict(row)) for row in connection.execute(text(
                "SELECT " + HEADER_SELECT + " FROM programs p WHERE p.user_id=:user_id "
                "ORDER BY p.program_id DESC"
            ), {"user_id": user_id}).mappings()]
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.get("/{program_id}", response_model=ProgramDetail)
def get_program(program_id: Annotated[int, BeforeValidator(path_integer), Path(gt=0, le=2147483647)], request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            result = read_program(connection, current_user_id(request, connection), program_id)
            if result is None:
                raise HTTPException(404, "Program not found.")
            return result
    except SQLAlchemyError:
        raise database_unavailable() from None


def check_available(connection, user_id, exercise_ids):
    """422 unless every exercise exists, is a system or own exercise, and uses selected equipment."""
    rows = list(connection.execute(text(
        "SELECT exercise_id, equipment_id, created_by_user_id FROM exercises "
        "WHERE exercise_id IN :ids ORDER BY exercise_id FOR UPDATE"
    ).bindparams(bindparam("ids", expanding=True)), {"ids": exercise_ids}).mappings())
    selected = {row["equipment_id"] for row in connection.execute(text(
        "SELECT equipment_id FROM user_equipment WHERE user_id=:user_id FOR UPDATE"
    ), {"user_id": user_id}).mappings()}
    if (len(rows) != len(exercise_ids) or any(
        row["created_by_user_id"] not in (None, user_id) or row["equipment_id"] not in selected
        for row in rows
    )):
        raise HTTPException(422, "Program contains unavailable exercises.")


def lock_program(connection, user_id, program_id):
    """404 unless the program belongs to this user; locks it until the transaction ends."""
    if connection.execute(text(
        "SELECT program_id FROM programs WHERE program_id=:program_id AND user_id=:user_id FOR UPDATE"
    ), {"program_id": program_id, "user_id": user_id}).scalar_one_or_none() is None:
        raise HTTPException(404, "Program not found.")


@router.post("", response_model=ProgramDetail, status_code=201)
def create_program(payload: ProgramCreate, request: Request):
    requested_ids = sorted({item.exercise_id for item in payload.exercises})
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            check_available(connection, user_id, requested_ids)
            header = payload.model_dump(exclude={"exercises"}, exclude_unset=True)
            header["user_id"] = user_id
            columns = [name for name in HEADER_COLUMNS if name != "program_id" and name in header]
            insert = connection.execute(text(
                "INSERT INTO programs (" + ",".join(columns) + ") VALUES (" +
                ",".join(":" + name for name in columns) + ")"
            ), header)
            program_id = insert.lastrowid
            connection.execute(text(
                "INSERT INTO program_exercises (program_id,exercise_id,day_order,exercise_order,"
                "target_sets,rep_min,rep_max,target_weight,target_rpe,target_rest_seconds) VALUES "
                "(:program_id,:exercise_id,:day_order,:exercise_order,:target_sets,:rep_min,:rep_max,"
                ":target_weight,:target_rpe,:target_rest_seconds)"
            ), [{"program_id": program_id, **item.model_dump()} for item in payload.exercises])
            response = read_program(connection, user_id, program_id)
            if response is None:
                raise RuntimeError("Inserted program could not be read back.")
        return response
    except SQLAlchemyError:
        raise database_unavailable() from None


ProgramID = Annotated[int, BeforeValidator(path_integer), Path(gt=0, le=2147483647)]
ItemID = Annotated[int, BeforeValidator(path_integer), Path(gt=0, le=2147483647)]


@router.delete("/{program_id}", status_code=204, response_class=Response)
def delete_program(program_id: ProgramID, request: Request, confirm: Literal["true"] = Query(...)):
    """One DELETE; the foreign keys do the rest: program_exercises ON DELETE CASCADE (removed),
    workout_sessions.program_id and set_logs.program_exercise_id ON DELETE SET NULL (history kept)."""
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            deleted = connection.execute(text(
                "DELETE FROM programs WHERE program_id=:program_id AND user_id=:user_id"
            ), {"program_id": program_id, "user_id": user_id})
            if deleted.rowcount == 0:
                raise HTTPException(404, "Program not found.")
        return Response(status_code=204)
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.post("/{program_id}/exercises", response_model=ProgramDetail, status_code=201)
def add_exercise(program_id: ProgramID, payload: ExerciseAdd, request: Request):
    """Append one exercise to the end of a day (exercise_order = that day's max + 1)."""
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            lock_program(connection, user_id, program_id)  # also serializes concurrent adds
            check_available(connection, user_id, [payload.exercise_id])
            next_order = connection.execute(text(
                "SELECT COALESCE(MAX(exercise_order), 0) + 1 FROM program_exercises "
                "WHERE program_id=:program_id AND day_order=:day_order"
            ), {"program_id": program_id, "day_order": payload.day_order}).scalar_one()
            connection.execute(text(
                "INSERT INTO program_exercises (program_id,exercise_id,day_order,exercise_order,"
                "target_sets,rep_min,rep_max,target_weight,target_rpe,target_rest_seconds) VALUES "
                "(:program_id,:exercise_id,:day_order,:exercise_order,:target_sets,:rep_min,:rep_max,"
                ":target_weight,:target_rpe,:target_rest_seconds)"
            ), {"program_id": program_id, "exercise_order": next_order, **payload.model_dump()})
            return read_program(connection, user_id, program_id)
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.delete("/{program_id}/exercises/{program_exercise_id}", response_model=ProgramDetail)
def remove_exercise(program_id: ProgramID, program_exercise_id: ItemID, request: Request):
    """Remove one exercise. Logged sets keep their history: set_logs.program_exercise_id
    becomes NULL (ON DELETE SET NULL) and set_logs.exercise_id still names the exercise."""
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            lock_program(connection, user_id, program_id)
            items = connection.execute(text(
                "SELECT program_exercise_id FROM program_exercises WHERE program_id=:program_id"
            ), {"program_id": program_id}).scalars().all()
            if program_exercise_id not in items:
                raise HTTPException(404, "Program exercise not found.")
            if len(items) == 1:  # same rule as POST /programs: at least one exercise
                raise HTTPException(409, "A program needs at least one exercise; delete the program instead.")
            connection.execute(text(
                "DELETE FROM program_exercises WHERE program_exercise_id=:item AND program_id=:program_id"
            ), {"item": program_exercise_id, "program_id": program_id})
            return read_program(connection, user_id, program_id)
    except SQLAlchemyError:
        raise database_unavailable() from None
