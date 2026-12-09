"""Demo-only profile API against the existing schema; no user/schema creation."""

import re
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError


DEMO_EMAIL = "demo@gmail.com"
# A new profile row needs these five (the generator uses them).
REQUIRED_FIELDS = (
    "fitness_level", "primary_goal", "workout_location",
    "days_per_week", "minutes_per_session",
)
# Optional body stats, also user_profiles columns. users.name is handled separately.
PROFILE_FIELDS = (*REQUIRED_FIELDS, "gender", "birth_date", "height_cm")
PROFILE_SELECT = text(
    "SELECT p.profile_id, p.user_id, u.name, p.fitness_level, p.primary_goal, "
    "p.workout_location, p.days_per_week, p.minutes_per_session, "
    "p.gender, p.birth_date, p.height_cm "
    "FROM user_profiles p JOIN users u ON u.user_id = p.user_id WHERE p.user_id = :user_id"
)


def birth_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("Use YYYY-MM-DD.")
    result = date.fromisoformat(value)
    if not date(1900, 1, 1) <= result <= date.today():
        raise ValueError("Birth date must be between 1900-01-01 and today.")
    return result


FitnessLevel = Literal["Beginner", "Novice", "Intermediate", "Advanced", "Expert"]
PrimaryGoal = Literal["Build muscle", "Lose fat", "General fitness",
                      "Maintain weight", "Lose fat and build muscle"]
WorkoutLocation = Literal["Home", "Gym"]
WorkoutDays = Annotated[int, Field(strict=True, ge=1, le=7)]
SessionMinutes = Annotated[int, Field(strict=True, gt=0, le=2147483647)]
Gender = Literal["Male", "Female"]
BirthDate = Annotated[date, BeforeValidator(birth_date)]
HeightCm = Annotated[float, Field(strict=True, ge=50, le=250)]  # column is DECIMAL(5,2)
Name = Annotated[str, Field(strict=True, min_length=1, max_length=100)]  # users.name VARCHAR(100)


class ProfilePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fitness_level: FitnessLevel | None = None
    primary_goal: PrimaryGoal | None = None
    workout_location: WorkoutLocation | None = None
    days_per_week: WorkoutDays | None = None
    minutes_per_session: SessionMinutes | None = None
    gender: Gender | None = None
    birth_date: BirthDate | None = None
    height_cm: HeightCm | None = None
    name: Name | None = None

    @model_validator(mode="after")
    def require_nonempty_values(self):
        if not self.model_fields_set:
            raise ValueError("Supply at least one profile field.")
        if any(getattr(self, name) is None for name in self.model_fields_set):
            raise ValueError("Supplied profile fields must not be null.")
        return self


class ProfileResponse(BaseModel):
    profile_id: int
    user_id: int
    name: str  # from users
    # Read existing SQL values faithfully, including legacy text and NULLs.
    fitness_level: str | None
    primary_goal: str | None
    workout_location: str | None
    days_per_week: int | None
    minutes_per_session: int | None
    gender: str | None
    birth_date: date | None
    height_cm: Decimal | None  # JSON string, like other DECIMAL columns


router = APIRouter(prefix="/profile", tags=["Demo profile"])


def demo_user_id(connection, *, lock=False):
    query = "SELECT user_id FROM users WHERE email = :email"
    if lock:
        query += " FOR UPDATE"
    user_id = connection.execute(text(query), {"email": DEMO_EMAIL}).scalar_one_or_none()
    if user_id is None:
        raise HTTPException(status_code=404, detail="Demo user not found.")
    return user_id


def read_profile(connection, user_id):
    return connection.execute(PROFILE_SELECT, {"user_id": user_id}).mappings().one_or_none()


def database_unavailable():
    return HTTPException(status_code=503, detail="Database unavailable.")


@router.get("", response_model=ProfileResponse)
def get_profile(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = demo_user_id(connection)
            profile = read_profile(connection, user_id)
            if profile is None:
                raise HTTPException(status_code=404, detail="Profile not found.")
            return ProfileResponse.model_validate(dict(profile))
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.patch("", response_model=ProfileResponse)
def patch_profile(payload: ProfilePatch, request: Request):
    changes = payload.model_dump(exclude_unset=True)
    try:
        # Lock the existing demo user to serialize updates and first creation.
        # begin() commits on success and rolls back on any exception, including
        # validation/readback or commit failures. No other user's rows are used.
        with request.app.state.database_engine.begin() as connection:
            user_id = demo_user_id(connection, lock=True)
            existing = read_profile(connection, user_id)
            fields = [name for name in PROFILE_FIELDS if name in changes]
            parameters = {"user_id": user_id, **{name: changes[name] for name in fields}}
            if existing is None:
                missing = [name for name in REQUIRED_FIELDS if name not in changes]
                if missing:
                    raise HTTPException(
                        status_code=422,
                        detail={
                            "message": "Creating a profile requires all five fields.",
                            "missing_fields": missing,
                        },
                    )
                columns = ", ".join(["user_id", *fields])
                values = ", ".join(":" + name for name in ["user_id", *fields])
                statement = text(f"INSERT INTO user_profiles ({columns}) VALUES ({values})")
            elif fields:
                # Column names come only from the fixed allowlist, never input.
                assignments = ", ".join(f"{name} = :{name}" for name in fields)
                statement = text(
                    f"UPDATE user_profiles SET {assignments} WHERE user_id = :user_id"
                )
            else:
                statement = None  # only the name changed
            if statement is not None:
                connection.execute(statement, parameters)
            if "name" in changes:
                # The nickname lives in users, not user_profiles; same transaction.
                connection.execute(text("UPDATE users SET name = :name WHERE user_id = :user_id"),
                                   {"user_id": user_id, "name": changes["name"]})
            latest = read_profile(connection, user_id)
            response = ProfileResponse.model_validate(dict(latest))
        return response
    except SQLAlchemyError:
        raise database_unavailable() from None
