"""Program acceptance using an owned six-table MySQL fixture; never reset source."""

import hashlib
import io
import json
import re
import sys
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from threading import Event, Lock
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import event, text
from sqlalchemy.exc import OperationalError

from backend.auth import make_token
from backend.config import Settings
from backend.database import create_database_engine
from backend.main import create_app
from backend.verify_equipment_mysql import EquipmentMySQLTests


ROOT = Path(__file__).resolve().parents[1]
TABLES = ("users", "equipment", "user_equipment", "exercises", "programs", "program_exercises")
SOURCE_KEYS = {
    "users": "user_id", "user_profiles": "profile_id", "body_measurements": "measurement_id",
    "equipment": "equipment_id", "user_equipment": "user_equipment_id", "exercises": "exercise_id",
    "user_exercise_preferences": "preference_id", "programs": "program_id",
    "program_exercises": "program_exercise_id", "workout_sessions": "session_id", "set_logs": "set_log_id",
}
ITEM = {"exercise_id": 101, "day_order": 1, "exercise_order": 1,
        "target_sets": 3, "rep_min": 8, "rep_max": 12}
PAYLOAD = {"program_name": "Fixture program", "exercises": [ITEM]}


def protected_snapshot(engine):
    """Read-only consistent snapshot of all source schema/data, with fixed names."""
    digest = hashlib.sha256()
    with engine.connect().execution_options(isolation_level="REPEATABLE READ") as connection:
        for table, key in SOURCE_KEYS.items():
            ddl = connection.exec_driver_sql(f"SHOW CREATE TABLE `{table}`").one()[1]
            rows = connection.execute(text(f"SELECT * FROM `{table}` ORDER BY `{key}`")).all()
            digest.update(json.dumps([table, ddl, [list(row) for row in rows]],
                                     default=str, ensure_ascii=False).encode("utf-8"))
    return digest.hexdigest()


class ProgramMySQLTests(unittest.TestCase):
    engine = None
    client = None

    def setUp(self):
        with self.engine.begin() as connection:
            connection.execute(text("DELETE FROM program_exercises"))
            connection.execute(text("DELETE FROM programs"))
        EquipmentMySQLTests.setUp(self)
        with self.engine.begin() as connection:
            connection.execute(text(
                "INSERT INTO programs(program_id,user_id,program_name,status) "
                "VALUES (501,99,'Other program',NULL),(502,42,'Legacy empty',NULL)"
            ))

    def rows(self, table):
        with self.engine.connect() as connection:
            return [tuple(row) for row in connection.execute(text(
                f"SELECT * FROM {table} ORDER BY {SOURCE_KEYS[table]}"
            )).all()]

    def counts(self):
        return {table: self.rows(table) for table in ("programs", "program_exercises")}

    def create(self, payload=None):
        response = self.client.post("/programs", json=payload or PAYLOAD)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_roundtrip_order_decimals_nulls_defaults_and_generated_ids(self):
        payload = {**PAYLOAD, "exercises": [
            {**ITEM, "day_order": 3, "exercise_order": 5, "target_weight": 999.99, "target_rpe": 10.0},
            {**ITEM, "exercise_id": 103, "target_rest_seconds": 0},
        ], "start_date": "1000-01-01", "end_date": "9999-12-31"}
        body = self.create(payload)
        self.assertEqual(body["user_id"], 42)
        self.assertEqual(body["status"], "ACTIVE")
        self.assertEqual([x["day_order"] for x in body["exercises"]], [1, 3])
        self.assertIsNone(body["exercises"][0]["target_weight"])
        self.assertEqual(body["exercises"][1]["target_weight"], "999.99")
        self.assertEqual(body["exercises"][1]["target_rpe"], "10.0")
        self.assertEqual(self.client.get(f'/programs/{body["program_id"]}').json(), body)
        with self.engine.connect() as connection:
            count = connection.execute(text("SELECT COUNT(*) FROM program_exercises WHERE program_id=:id"),
                                       {"id": body["program_id"]}).scalar_one()
        self.assertEqual(count, 2)
        self.assertEqual(len({x["program_exercise_id"] for x in body["exercises"]}), 2)

    def test_list_owner_scoping_legacy_empty_and_nonexistent_detail(self):
        before = self.counts()
        self.assertEqual([p["program_id"] for p in self.client.get("/programs?user_id=99").json()], [502])
        body = self.client.get("/programs/502").json()
        self.assertIsNone(body["status"])
        self.assertEqual(body["exercises"], [])
        for identity in (501, 999999):
            response = self.client.get(f"/programs/{identity}")
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.json(), {"detail": "Program not found."})
        self.assertEqual(before, self.counts())

    def test_invalid_references_visibility_equipment_and_bodyweight(self):
        before = self.counts()
        for identity in (999999, 104, 105, 106):
            response = self.client.post("/programs", json={**PAYLOAD,
                "exercises": [ITEM, {**ITEM, "exercise_id": identity, "exercise_order": 2}]})
            self.assertEqual(response.status_code, 422)
            self.assertEqual(response.json(), {"detail": "Program contains unavailable exercises."})
            self.assertEqual(before, self.counts())
        self.assertEqual(self.client.patch("/user-equipment", json={"remove_equipment_ids": [17]}).status_code, 200)
        self.assertEqual(self.client.post("/programs", json=PAYLOAD).status_code, 422)
        self.assertEqual(before, self.counts())

    def test_validation_rejections_leave_tables_intact(self):
        before = self.counts()
        cases = [{**PAYLOAD, "exercises": []}, {**PAYLOAD, "user_id": 99},
                 {**PAYLOAD, "start_date": "0001-01-01"},
                 {**PAYLOAD, "start_date": "2026-12-31", "end_date": "2026-01-01"},
                 {**PAYLOAD, "exercises": [ITEM, ITEM]}]
        for field, value in (("target_sets", 0), ("rep_min", True), ("rep_max", 7),
                             ("target_weight", 1000), ("target_weight", 999.995),
                             ("target_rpe", 7.55), ("target_rest_seconds", -1)):
            cases.append({**PAYLOAD, "exercises": [{**ITEM, field: value}]})
        for body in cases:
            self.assertEqual(self.client.post("/programs", json=body).status_code, 422)
        self.assertEqual(before, self.counts())

    def test_duplicate_names_separate_programs_and_optional_status(self):
        first = self.create({**PAYLOAD, "status": None, "focus_area": "Legacy free text"})
        second = self.create({**PAYLOAD, "status": "Custom"})
        self.assertNotEqual(first["program_id"], second["program_id"])
        self.assertIsNone(first["status"])
        self.assertEqual(second["status"], "Custom")
        ids = [p["program_id"] for p in self.client.get("/programs").json()]
        self.assertEqual(ids, sorted(ids, reverse=True))

    def test_saved_program_survives_equipment_removal(self):
        created = self.create()
        self.assertEqual(self.client.patch("/user-equipment", json={"remove_equipment_ids": [17]}).status_code, 200)
        self.assertEqual(self.client.get(f'/programs/{created["program_id"]}').json(), created)

    def test_missing_demo_user(self):
        with self.engine.begin() as connection:
            connection.execute(text("DELETE FROM users WHERE user_id=42"))
        before = self.counts()
        self.assertEqual(self.client.post("/programs", json=PAYLOAD).status_code, 401)
        self.assertEqual(self.client.get("/programs").status_code, 401)
        self.assertEqual(self.client.get("/programs/501").status_code, 401)
        self.assertEqual(before, self.counts())

    def test_rollback_after_real_header_and_prescription_inserts(self):
        for table in ("programs", "program_exercises"):
            before = self.counts()

            def fail_after_write(conn, cursor, statement, parameters, context, executemany):
                if statement.startswith("INSERT INTO " + table + " "):
                    raise OperationalError("fixture injected error", {}, Exception("fixture"))

            event.listen(self.engine, "after_cursor_execute", fail_after_write)
            try:
                self.assertEqual(self.client.post("/programs", json=PAYLOAD).status_code, 503)
            finally:
                event.remove(self.engine, "after_cursor_execute", fail_after_write)
            self.assertEqual(before, self.counts())

    def coordinated(self, first, second):
        acquired, attempted, release = Event(), Event(), Event()
        guard = Lock()
        state = {"attempts": 0, "returns": 0}

        def before(conn, cursor, statement, params, context, many):
            if "SELECT user_id FROM users" in statement and "FOR UPDATE" in statement:
                with guard:
                    state["attempts"] += 1
                    if state["attempts"] == 2:
                        attempted.set()

        def after(conn, cursor, statement, params, context, many):
            if "SELECT user_id FROM users" in statement and "FOR UPDATE" in statement:
                with guard:
                    state["returns"] += 1
                    number = state["returns"]
                if number == 1:
                    acquired.set()
                    if not release.wait(10):
                        raise RuntimeError("Fixture coordination timed out.")

        event.listen(self.engine, "before_cursor_execute", before)
        event.listen(self.engine, "after_cursor_execute", after)
        try:
            with ThreadPoolExecutor(max_workers=2) as executor:
                one = executor.submit(first)
                try:
                    self.assertTrue(acquired.wait(10))
                    two = executor.submit(second)
                    self.assertTrue(attempted.wait(10))
                    self.assertEqual(state["returns"], 1)
                finally:
                    release.set()
                result = [one.result(timeout=20), two.result(timeout=20)]
            self.assertEqual(state, {"attempts": 2, "returns": 2})
            return result
        finally:
            release.set()
            event.remove(self.engine, "before_cursor_execute", before)
            event.remove(self.engine, "after_cursor_execute", after)

    def test_concurrent_creates_are_separate_complete_programs(self):
        responses = self.coordinated(
            lambda: self.client.post("/programs", json=PAYLOAD),
            lambda: self.client.post("/programs", json=PAYLOAD))
        self.assertEqual([r.status_code for r in responses], [201, 201])
        self.assertNotEqual(responses[0].json()["program_id"], responses[1].json()["program_id"])
        self.assertEqual(len(self.rows("program_exercises")), 2)

    def test_create_then_equipment_remove_serializes(self):
        responses = self.coordinated(
            lambda: self.client.post("/programs", json=PAYLOAD),
            lambda: self.client.patch("/user-equipment", json={"remove_equipment_ids": [17]}))
        self.assertEqual([r.status_code for r in responses], [201, 200])
        body = responses[0].json()
        self.assertEqual(self.client.get(f'/programs/{body["program_id"]}').json(), body)

    def test_equipment_remove_then_create_uses_current_selection(self):
        before = self.counts()
        responses = self.coordinated(
            lambda: self.client.patch("/user-equipment", json={"remove_equipment_ids": [17]}),
            lambda: self.client.post("/programs", json=PAYLOAD))
        self.assertEqual([r.status_code for r in responses], [200, 422])
        self.assertEqual(before, self.counts())


def main():
    name = "swp_program_test_" + uuid.uuid4().hex
    report = {"passed": False, "tests_run": 0, "test_database": name,
              "test_database_removed": False, "source_schema_and_data_unchanged": False,
              "method": "in-process HTTP with real MySQL and synthetic six-table fixture",
              "rollback_method": "injected error after actual INSERT execution"}
    source_engine = fixture_engine = None
    owned, before = False, None
    try:
        settings = Settings.load()
        if name == settings.database or not re.fullmatch(r"swp_program_test_[0-9a-f]{32}", name):
            raise RuntimeError("Invalid fixture name.")
        source_engine = create_database_engine(settings)
        before = protected_snapshot(source_engine)
        schema = (ROOT / "database" / "Project_add_Equipment.sql").read_text(encoding="utf-8-sig")
        statements = []
        for table in TABLES:
            match = re.search(r"CREATE TABLE " + table + r"\s*\(.*?\);", schema, re.DOTALL)
            if match is None:
                raise RuntimeError("Missing fixture DDL.")
            statements.append(match.group(0))
        with source_engine.connect() as connection:
            report["mysql_version"] = connection.execute(text("SELECT VERSION()")).scalar_one()
            connection.exec_driver_sql(f"CREATE DATABASE `{name}`")
            owned = True
        fixture_engine = create_database_engine(replace(settings, database=name))
        with fixture_engine.connect() as connection:
            for statement in statements:
                connection.exec_driver_sql(statement)
            engines = connection.execute(text(
                "SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=:name"
            ), {"name": name}).scalars().all()
            if len(engines) != len(TABLES) or any(value.upper() != "INNODB" for value in engines):
                raise RuntimeError("Fixture requires InnoDB.")
        ProgramMySQLTests.engine = fixture_engine
        with patch("backend.main.create_database_engine", return_value=fixture_engine):
            with TestClient(create_app()) as client:
                ProgramMySQLTests.client = client
                client.headers["Authorization"] = f"Bearer {make_token(42)}"  # fixture user 42
                suite = unittest.defaultTestLoader.loadTestsFromTestCase(ProgramMySQLTests)
                result = unittest.TextTestRunner(stream=io.StringIO(), verbosity=2).run(suite)
        report.update(tests_run=result.testsRun, test_checks_passed=result.wasSuccessful(),
                      failed_tests=[test.id().rsplit(".", 1)[-1] for test, _ in result.failures],
                      error_tests=[test.id().rsplit(".", 1)[-1] for test, _ in result.errors])
        # Only assertion text from synthetic fixtures; never print driver exceptions.
        report["assertion_failures"] = [trace.rsplit("AssertionError:", 1)[-1].strip()
                                        for _, trace in result.failures]
    except Exception:
        report["error"] = "Check dependencies, local MySQL, source schema and CREATE/DROP privileges."
    finally:
        if fixture_engine is not None:
            fixture_engine.dispose()
        if owned and source_engine is not None:
            try:
                with source_engine.connect() as connection:
                    connection.exec_driver_sql(f"DROP DATABASE `{name}`")
                report["test_database_removed"] = True
            except Exception:
                report["cleanup_error"] = "Owned fixture cleanup failed."
        if before is not None and source_engine is not None:
            try:
                report["source_schema_and_data_unchanged"] = before == protected_snapshot(source_engine)
            except Exception:
                report["source_check_error"] = "Source verification failed."
        if source_engine is not None:
            source_engine.dispose()
    expected = unittest.defaultTestLoader.loadTestsFromTestCase(ProgramMySQLTests).countTestCases()
    report["passed"] = bool(report.get("test_checks_passed") and report["tests_run"] == expected
                            and report["test_database_removed"] and report["source_schema_and_data_unchanged"])
    directory = ROOT / "backend" / "test-results"
    directory.mkdir(exist_ok=True)
    destination = directory / (name + ".json")
    destination.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    report["report_file"] = str(destination.relative_to(ROOT))
    print(json.dumps(report, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
