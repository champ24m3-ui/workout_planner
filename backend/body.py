"""Body weight history: the existing body_measurements table (one user -> many rows).

GET lists the demo user's weigh-ins, newest first. POST adds one weigh-in; rows
are never updated, so the history can be charted. measured_at uses the
column's DEFAULT CURRENT_TIMESTAMP.
"""

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from backend.profile import current_user_id, database_unavailable


class MeasurementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Column is DECIMAL(5,2) with CHECK (weight_kg > 0).
    weight_kg: Annotated[float, Field(strict=True, ge=20, le=400)]


class Measurement(BaseModel):
    measurement_id: int
    measured_at: datetime
    weight_kg: Decimal  # JSON string, like other DECIMAL columns


LIST_SQL = text(
    "SELECT measurement_id, measured_at, weight_kg FROM body_measurements "
    "WHERE user_id = :user_id ORDER BY measured_at DESC, measurement_id DESC"
)
INSERT_SQL = text("INSERT INTO body_measurements (user_id, weight_kg) VALUES (:user_id, :weight_kg)")
READ_SQL = text(
    "SELECT measurement_id, measured_at, weight_kg FROM body_measurements "
    "WHERE measurement_id = :measurement_id"
)

router = APIRouter(prefix="/body-measurements", tags=["Body measurements"])


@router.get("", response_model=list[Measurement])
def list_measurements(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)
            return [dict(row) for row in connection.execute(LIST_SQL, {"user_id": user_id}).mappings()]
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.post("", response_model=Measurement, status_code=201)
def add_measurement(payload: MeasurementCreate, request: Request):
    try:
        # begin(): INSERT and read-back commit together or roll back together.
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection)
            result = connection.execute(INSERT_SQL, {"user_id": user_id, "weight_kg": payload.weight_kg})
            row = connection.execute(READ_SQL, {"measurement_id": result.lastrowid}).mappings().one()
            return dict(row)
    except SQLAlchemyError:
        raise database_unavailable() from None
