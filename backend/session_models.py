"""Strict session input contracts; legacy response rows retain their SQL values."""

import json
import re
from datetime import date, datetime
from decimal import Decimal, DecimalException
from typing import Annotated

from fastapi import HTTPException, Path, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator

from backend.programs import CalendarDate, Effort, PositiveInt, Rest, Weight, reject_constant


class SessionJSONRoute(APIRoute):
    """Preserve decimal tokens on both write methods, scoped to this router."""

    def get_route_handler(self):
        original = super().get_route_handler()

        async def handler(request: Request):
            if request.method in ("POST", "PATCH"):
                try:
                    request._json = json.loads(await request.body(), parse_float=Decimal,
                                               parse_constant=reject_constant)
                except (ValueError, UnicodeError, DecimalException, RecursionError):
                    raise HTTPException(422, "Invalid JSON body.") from None
            try:
                return await original(request)
            except RequestValidationError as error:
                return JSONResponse(status_code=422, content={"detail": [
                    {"type": item["type"], "loc": list(item["loc"]), "msg": item["msg"]}
                    for item in error.errors()
                ]})

        return handler


def local_datetime(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}", value
    ):
        raise ValueError("Use YYYY-MM-DDTHH:MM:SS in Asia/Bangkok, without an offset.")
    result = datetime.fromisoformat(value)
    if result.year < 1000:
        raise ValueError("Datetime must be within years 1000 through 9999.")
    return result


def id_integer(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]+", value):
        raise ValueError("Use a positive integer ID.")
    return int(value)


ResourceID = Annotated[int, BeforeValidator(id_integer), Path(gt=0, le=2147483647)]
LocalDatetime = Annotated[datetime, BeforeValidator(local_datetime)]
StrictBoolean = Annotated[bool, Field(strict=True)]


def validate_times(header):
    start, end, day = header.get("start_time"), header.get("end_time"), header["session_date"]
    if start is not None and start.date() != day:
        raise ValueError("start_time must be on session_date.")
    if end is not None and end.date() < day:
        raise ValueError("end_time must not precede session_date.")
    if start is not None and end is not None and end < start:
        raise ValueError("end_time must not precede start_time.")


def set_key(item):
    planned = item.get("program_exercise_id")
    return ("planned", planned, item["set_number"]) if planned is not None else (
        "ad_hoc", item["exercise_id"], item["set_number"])


def unique_sets(items):
    keys = [set_key(item.model_dump()) for item in items]
    if len(set(keys)) != len(keys):
        raise ValueError("Set positions must not repeat within one batch.")


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SetCreate(InputModel):
    exercise_id: PositiveInt
    program_exercise_id: PositiveInt | None = None
    set_number: PositiveInt
    actual_reps: Rest
    actual_weight: Weight | None = None
    rpe: Effort | None = None
    rir: Rest | None = None
    actual_rest_seconds: Rest | None = None
    completed: StrictBoolean | None = True


class SetPatch(InputModel):
    exercise_id: PositiveInt | None = None
    program_exercise_id: PositiveInt | None = None
    set_number: PositiveInt | None = None
    actual_reps: Rest | None = None
    actual_weight: Weight | None = None
    rpe: Effort | None = None
    rir: Rest | None = None
    actual_rest_seconds: Rest | None = None
    completed: StrictBoolean | None = None

    @model_validator(mode="after")
    def check_patch(self):
        if not self.model_fields_set:
            raise ValueError("Supply at least one set field.")
        for field in self.model_fields_set & {"exercise_id", "set_number", "actual_reps"}:
            if getattr(self, field) is None:
                raise ValueError("Required set fields cannot be null.")
        return self


class SessionCreate(InputModel):
    session_date: CalendarDate
    program_id: PositiveInt | None = None
    start_time: LocalDatetime | None = None
    end_time: LocalDatetime | None = None
    sets: Annotated[list[SetCreate], Field(strict=True)] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_header_and_batch(self):
        validate_times(self.model_dump(exclude={"sets"}))
        unique_sets(self.sets)
        return self


class SessionPatch(InputModel):
    session_date: CalendarDate | None = None
    program_id: PositiveInt | None = None
    start_time: LocalDatetime | None = None
    end_time: LocalDatetime | None = None

    @model_validator(mode="after")
    def check_patch(self):
        if not self.model_fields_set:
            raise ValueError("Supply at least one session field.")
        if "session_date" in self.model_fields_set and self.session_date is None:
            raise ValueError("session_date cannot be null.")
        return self


class SetBatch(InputModel):
    sets: Annotated[list[SetCreate], Field(min_length=1, strict=True)]

    @model_validator(mode="after")
    def check_batch(self):
        unique_sets(self.sets)
        return self


class SessionHeader(BaseModel):
    session_id: int
    user_id: int
    program_id: int | None
    session_date: date
    start_time: datetime | None
    end_time: datetime | None


class SetResponse(BaseModel):
    set_log_id: int
    session_id: int
    program_exercise_id: int | None
    exercise_id: int
    set_number: int
    actual_weight: Decimal | None
    actual_reps: int
    rpe: Decimal | None
    rir: int | None
    actual_rest_seconds: int | None
    completed: bool | None


class SessionDetail(SessionHeader):
    sets: list[SetResponse]
