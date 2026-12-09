"""POST /auth/login and GET /auth/me.

Login reads one row from users by username (stored in users.email, UNIQUE)
and checks the password against users.password_hash. It never writes.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPBearer
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from backend.auth import hash_password, make_token, verify_password
from backend.profile import current_user_id, database_unavailable


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Annotated[str, Field(strict=True, min_length=1, max_length=100)]
    password: Annotated[str, Field(strict=True, min_length=1, max_length=200)]


class Me(BaseModel):
    user_id: int
    username: str
    name: str


class LoginResponse(Me):
    token: str


LOGIN_SQL = text("SELECT user_id, email AS username, name, password_hash FROM users "
                 "WHERE email = :username")
ME_SQL = text("SELECT user_id, email AS username, name FROM users WHERE user_id = :user_id")

# Checked when the username does not exist, so both failures take about the same time.
DUMMY_HASH = hash_password("not-a-real-password")

router = APIRouter(prefix="/auth", tags=["Login"])


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            user = connection.execute(LOGIN_SQL, {"username": payload.username}).mappings().one_or_none()
    except SQLAlchemyError:
        raise database_unavailable() from None
    stored = user["password_hash"] if user else DUMMY_HASH
    if not verify_password(payload.password, stored) or user is None:
        # Same message for unknown user and wrong password.
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    return {"user_id": user["user_id"], "username": user["username"], "name": user["name"],
            "token": make_token(user["user_id"])}


@router.get("/me", response_model=Me, dependencies=[Depends(HTTPBearer(auto_error=False))])
def me(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)
            return dict(connection.execute(ME_SQL, {"user_id": user_id}).mappings().one())
    except SQLAlchemyError:
        raise database_unavailable() from None
