"""Demo session/history operations, preserving the existing schema and programs."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import bindparam, text
from sqlalchemy.exc import SQLAlchemyError

from backend.profile import current_user_id, database_unavailable
from backend.session_models import (
    ResourceID, SessionCreate, SessionDetail, SessionHeader, SessionJSONRoute,
    SessionPatch, SetBatch, SetPatch, SetResponse, set_key, validate_times,
)


router = APIRouter(prefix="/sessions", tags=["Demo sessions"], route_class=SessionJSONRoute)
HEADER_COLUMNS = ("session_id", "user_id", "program_id", "session_date", "start_time", "end_time")
SET_COLUMNS = ("set_log_id", "session_id", "program_exercise_id", "exercise_id", "set_number",
               "actual_weight", "actual_reps", "rpe", "rir", "actual_rest_seconds", "completed")
HEADER_SELECT = ", ".join("s." + name for name in HEADER_COLUMNS)
SET_INPUT = tuple(name for name in SET_COLUMNS if name not in ("set_log_id", "session_id"))
DETAIL_SELECT = text(
    "SELECT " + HEADER_SELECT + ", " + ", ".join("l." + name for name in SET_COLUMNS
                                                if name != "session_id") +
    " FROM workout_sessions s LEFT JOIN set_logs l ON l.session_id=s.session_id "
    "WHERE s.user_id=:user_id AND s.session_id=:session_id ORDER BY l.set_log_id"
)


def read_session(connection, user_id: int, session_id: int) -> SessionDetail | None:
    rows = list(connection.execute(DETAIL_SELECT, {
        "user_id": user_id, "session_id": session_id,
    }).mappings())
    if not rows:
        return None
    return SessionDetail(**{name: rows[0][name] for name in HEADER_COLUMNS}, sets=[
        SetResponse.model_validate({**dict(row), "session_id": session_id})
        for row in rows if row["set_log_id"] is not None
    ])


def saved_response(connection, user_id, session_id):
    response = read_session(connection, user_id, session_id)
    if response is None:
        raise RuntimeError("Saved session could not be read back.")
    return response


def lock_session(connection, user_id, session_id):
    row = connection.execute(text(
        "SELECT " + ", ".join(HEADER_COLUMNS) + " FROM workout_sessions "
        "WHERE user_id=:user_id AND session_id=:session_id FOR UPDATE"
    ), {"user_id": user_id, "session_id": session_id}).mappings().one_or_none()
    if row is None:
        raise HTTPException(404, "Session not found.")
    return dict(row)


def current_sets(connection, session_id):
    return [dict(row) for row in connection.execute(text(
        "SELECT " + ", ".join(SET_COLUMNS) + " FROM set_logs "
        "WHERE session_id=:session_id ORDER BY set_log_id FOR UPDATE"
    ), {"session_id": session_id}).mappings()]


def check_program(connection, user_id, program_id):
    if program_id is not None:
        found = connection.execute(text(
            "SELECT program_id FROM programs WHERE user_id=:user_id "
            "AND program_id=:program_id FOR UPDATE"
        ), {"user_id": user_id, "program_id": program_id}).mappings().one_or_none()
        if found is None:
            raise HTTPException(422, "Unavailable program reference.")


def check_associations(connection, program_id, items):
    ids = sorted({item["program_exercise_id"] for item in items
                  if item.get("program_exercise_id") is not None})
    if not ids:
        return
    if program_id is None:
        raise HTTPException(422, "Invalid planned set association.")
    rows = {row["program_exercise_id"]: row for row in connection.execute(text(
        "SELECT program_exercise_id, program_id, exercise_id FROM program_exercises "
        "WHERE program_exercise_id IN :ids ORDER BY program_exercise_id FOR UPDATE"
    ).bindparams(bindparam("ids", expanding=True)), {"ids": ids}).mappings()}
    if any(item.get("program_exercise_id") is not None and (
        item["program_exercise_id"] not in rows or
        rows[item["program_exercise_id"]]["program_id"] != program_id or
        rows[item["program_exercise_id"]]["exercise_id"] != item["exercise_id"]
    ) for item in items):
        raise HTTPException(422, "Invalid planned set association.")


def check_references(connection, user_id, program_id, items):
    if not items:
        return
    ids = sorted({item["exercise_id"] for item in items})
    rows = list(connection.execute(text(
        "SELECT exercise_id, created_by_user_id FROM exercises "
        "WHERE exercise_id IN :ids ORDER BY exercise_id FOR UPDATE"
    ).bindparams(bindparam("ids", expanding=True)), {"ids": ids}).mappings())
    if len(rows) != len(ids) or any(row["created_by_user_id"] not in (None, user_id) for row in rows):
        raise HTTPException(422, "Unavailable exercise reference.")
    check_associations(connection, program_id, items)


def check_positions(items, existing):
    occupied = {set_key(row) for row in existing}
    if any(set_key(item) in occupied for item in items):
        raise HTTPException(409, "Set position already exists.")


def insert_sets(connection, session_id, models):
    for item in models:
        # Omission must retain SQL defaults, in particular completed=TRUE.
        values = {"session_id": session_id, **item.model_dump(exclude_unset=True)}
        columns = ["session_id", *[name for name in SET_INPUT if name in values]]
        connection.execute(text(
            "INSERT INTO set_logs (" + ",".join(columns) + ") VALUES (" +
            ",".join(":" + name for name in columns) + ")"
        ), values)


def update_fields(connection, table, columns, changes, scope, parameters):
    # table/columns/scope are internal constants; user input only supplies bound values.
    selected = [name for name in columns if name in changes]
    connection.execute(text(
        "UPDATE " + table + " SET " + ",".join(name + "=:" + name for name in selected) +
        " WHERE " + scope
    ), {**parameters, **changes})


@router.get("", response_model=list[SessionHeader])
def get_sessions(request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            user_id = current_user_id(request, connection)
            return [SessionHeader.model_validate(dict(row)) for row in connection.execute(text(
                "SELECT " + HEADER_SELECT + " FROM workout_sessions s WHERE s.user_id=:user_id "
                "ORDER BY s.session_date DESC, s.session_id DESC"
            ), {"user_id": user_id}).mappings()]
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.get("/{session_id}", response_model=SessionDetail)
def get_session(session_id: ResourceID, request: Request):
    try:
        with request.app.state.database_engine.connect() as connection:
            result = read_session(connection, current_user_id(request, connection), session_id)
            if result is None:
                raise HTTPException(404, "Session not found.")
            return result
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.post("", response_model=SessionDetail, status_code=201)
def create_session(payload: SessionCreate, request: Request):
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            check_program(connection, user_id, payload.program_id)
            check_references(connection, user_id, payload.program_id,
                             [item.model_dump() for item in payload.sets])
            values = {"user_id": user_id, **payload.model_dump(exclude={"sets"})}
            columns = [name for name in HEADER_COLUMNS if name != "session_id"]
            result = connection.execute(text(
                "INSERT INTO workout_sessions (" + ",".join(columns) + ") VALUES (" +
                ",".join(":" + name for name in columns) + ")"
            ), values)
            session_id = result.lastrowid
            insert_sets(connection, session_id, payload.sets)
            response = saved_response(connection, user_id, session_id)
        return response
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.post("/{session_id}/sets", response_model=SessionDetail, status_code=201)
def append_sets(session_id: ResourceID, payload: SetBatch, request: Request):
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            header = lock_session(connection, user_id, session_id)
            existing = current_sets(connection, session_id)
            items = [item.model_dump() for item in payload.sets]
            check_positions(items, existing)
            check_program(connection, user_id, header["program_id"])
            check_references(connection, user_id, header["program_id"], items)
            insert_sets(connection, session_id, payload.sets)
            response = saved_response(connection, user_id, session_id)
        return response
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.patch("/{session_id}", response_model=SessionDetail)
def patch_session(session_id: ResourceID, payload: SessionPatch, request: Request):
    changes = payload.model_dump(exclude_unset=True)
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            header = lock_session(connection, user_id, session_id)
            merged = {**header, **changes}
            try:
                validate_times(merged)
            except ValueError as error:
                raise HTTPException(422, str(error)) from None
            if merged["program_id"] != header["program_id"]:
                check_program(connection, user_id, merged["program_id"])
                check_associations(connection, merged["program_id"], current_sets(connection, session_id))
            update_fields(connection, "workout_sessions", HEADER_COLUMNS[2:], changes,
                          "user_id=:user_id AND session_id=:session_id",
                          {"user_id": user_id, "session_id": session_id})
            response = saved_response(connection, user_id, session_id)
        return response
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.patch("/{session_id}/sets/{set_log_id}", response_model=SessionDetail)
def patch_set(session_id: ResourceID, set_log_id: ResourceID, payload: SetPatch, request: Request):
    changes = payload.model_dump(exclude_unset=True)
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            header = lock_session(connection, user_id, session_id)
            existing = current_sets(connection, session_id)
            old = next((item for item in existing if item["set_log_id"] == set_log_id), None)
            if old is None:
                raise HTTPException(404, "Set log not found.")
            merged = {**old, **changes}
            if {"exercise_id", "program_exercise_id"} & changes.keys():
                # Clearing a legacy planned link is a repair, not permission
                # to use its possibly inconsistent program for a new plan.
                if merged["program_exercise_id"] is not None:
                    check_program(connection, user_id, header["program_id"])
                check_references(connection, user_id, header["program_id"], [merged])
            if set_key(merged) != set_key(old):
                check_positions([merged], [item for item in existing if item["set_log_id"] != set_log_id])
            update_fields(connection, "set_logs", SET_INPUT, changes,
                          "session_id=:session_id AND set_log_id=:set_log_id",
                          {"session_id": session_id, "set_log_id": set_log_id})
            response = saved_response(connection, user_id, session_id)
        return response
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.delete("/{session_id}/sets/{set_log_id}", status_code=204, response_class=Response)
def delete_set(session_id: ResourceID, set_log_id: ResourceID, request: Request):
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            lock_session(connection, user_id, session_id)
            if not any(item["set_log_id"] == set_log_id for item in current_sets(connection, session_id)):
                raise HTTPException(404, "Set log not found.")
            connection.execute(text(
                "DELETE FROM set_logs WHERE session_id=:session_id AND set_log_id=:set_log_id"
            ), {"session_id": session_id, "set_log_id": set_log_id})
        return Response(status_code=204)
    except SQLAlchemyError:
        raise database_unavailable() from None


@router.delete("/{session_id}", status_code=204, response_class=Response)
def delete_session(session_id: ResourceID, request: Request, confirm: Literal["true"] = Query(...)):
    try:
        with request.app.state.database_engine.begin() as connection:
            user_id = current_user_id(request, connection, lock=True)
            lock_session(connection, user_id, session_id)
            connection.execute(text(
                "DELETE FROM workout_sessions WHERE user_id=:user_id AND session_id=:session_id"
            ), {"user_id": user_id, "session_id": session_id})
        return Response(status_code=204)
    except SQLAlchemyError:
        raise database_unavailable() from None
