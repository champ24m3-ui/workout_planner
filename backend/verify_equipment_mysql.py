"""Task 2.3 acceptance in an owned disposable MySQL database, never the source DB.

Run from the repository root: python -m backend.verify_equipment_mysql
Extracts only four CREATE TABLE statements; never executes the baseline reset.
"""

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
from threading import Barrier, Event, Lock
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import event, text
from sqlalchemy.exc import OperationalError

from backend.auth import make_token
from backend.config import Settings
from backend.database import create_database_engine
from backend.main import create_app
from backend.verify_profile_mysql import source_snapshot


ROOT = Path(__file__).resolve().parents[1]
TABLES = ("users", "equipment", "user_equipment", "exercises")


def protected_snapshot(engine):
    result = source_snapshot(engine)
    with engine.connect() as connection:
        rows = connection.execute(text(
            "SELECT * FROM user_equipment ORDER BY user_equipment_id"
        )).all()
    result["user_equipment_sha256"] = hashlib.sha256(
        json.dumps([list(row) for row in rows], default=str).encode("utf-8")
    ).hexdigest()
    return result


class EquipmentMySQLTests(unittest.TestCase):
    engine = None
    client = None

    def setUp(self):
        with self.engine.begin() as connection:
            for table in ("user_equipment", "exercises", "equipment", "users"):
                connection.execute(text(f"DELETE FROM {table}"))
            # Non-baseline IDs deliberately catch accidental hard-coded demo/seed IDs.
            connection.execute(text(
                "INSERT INTO users(user_id,name,email) VALUES "
                "(42,'Fixture demo','demo@gmail.com'),(99,'Other fixture','other@example.test')"
            ))
            connection.execute(text(
                "INSERT INTO equipment(equipment_id,equipment_name,category) VALUES "
                "(17,'Bodyweight',NULL),(23,'Dumbbell','Free Weight'),"
                "(31,'Barbell','Free Weight'),(45,'Yoga Mat','Accessory')"
            ))
            connection.execute(text(
                "INSERT INTO user_equipment(user_id,equipment_id) VALUES (42,17),(42,23),(99,31)"
            ))
            connection.execute(text(
                "INSERT INTO exercises(exercise_id,exercise_name,equipment_id,created_by_user_id,is_stretch) "
                "VALUES (101,'System bodyweight',17,NULL,FALSE),"
                "(102,'System dumbbell',23,NULL,NULL),(103,'Own dumbbell',23,42,FALSE),"
                "(104,'Other dumbbell',23,99,FALSE),(105,'System barbell',31,NULL,FALSE),"
                "(106,'Own barbell',31,42,FALSE),(107,'System stretch',45,NULL,TRUE)"
            ))

    def rows(self, table):
        keys = {"user_equipment": "user_equipment_id", "equipment": "equipment_id",
                "exercises": "exercise_id", "users": "user_id"}
        with self.engine.connect() as connection:
            return [dict(row) for row in connection.execute(
                text(f"SELECT * FROM {table} ORDER BY {keys[table]}")
            ).mappings()]

    def selected(self):
        response = self.client.get("/user-equipment")
        self.assertEqual(response.status_code, 200)
        return [row["equipment_id"] for row in response.json()]

    def exercise_ids(self, path="/exercises/eligible"):
        response = self.client.get(path)
        self.assertEqual(response.status_code, 200)
        return [row["exercise_id"] for row in response.json()]

    def change(self, **payload):
        response = self.client.patch("/user-equipment", json=payload)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_catalog_reads_preserve_nullable_fields_and_source_rows(self):
        before = {table: self.rows(table) for table in TABLES}
        equipment = self.client.get("/equipment")
        self.assertEqual(equipment.status_code, 200)
        self.assertEqual([row["equipment_id"] for row in equipment.json()], [17, 23, 31, 45])
        self.assertIsNone(equipment.json()[0]["category"])
        exercises = self.client.get("/exercises").json()
        self.assertIsNone(next(row for row in exercises if row["exercise_id"] == 102)["is_stretch"])
        self.assertTrue(all(row["optimal_rep_min"] is None for row in exercises))
        self.assertEqual(self.selected(), [17, 23])
        self.assertEqual(self.exercise_ids(), [101, 102, 103])
        self.assertEqual(before, {table: self.rows(table) for table in TABLES})

    def test_multiple_additions_and_removals_preserve_unmentioned_and_other_user(self):
        before = self.rows("user_equipment")
        masters = {table: self.rows(table) for table in ("equipment", "exercises", "users")}
        response = self.change(add_equipment_ids=[31, 45], remove_equipment_ids=[23])
        self.assertEqual([row["equipment_id"] for row in response], [17, 31, 45])
        self.assertEqual(self.selected(), [17, 31, 45])
        after = self.rows("user_equipment")
        for row in before:
            if row["user_id"] == 99 or row["equipment_id"] == 17:
                self.assertIn(row, after)
        self.assertEqual(masters, {table: self.rows(table) for table in masters})
        self.change(remove_equipment_ids=[17, 45])
        self.assertEqual(self.selected(), [31])

    def test_repeated_add_and_absent_remove_are_idempotent(self):
        before = self.rows("user_equipment")
        for _ in range(2):
            self.change(add_equipment_ids=[17, 23], remove_equipment_ids=[45])
        self.assertEqual(self.rows("user_equipment"), before)
        self.change(add_equipment_ids=[31])
        after = self.rows("user_equipment")
        self.change(add_equipment_ids=[31])
        self.assertEqual(self.rows("user_equipment"), after)

    def test_invalid_and_unknown_ids_leave_all_selections_unchanged(self):
        before = self.rows("user_equipment")
        for payload in (
            {}, {"add_equipment_ids": [], "remove_equipment_ids": []},
            {"add_equipment_ids": [31], "remove_equipment_ids": [31]},
            {"add_equipment_ids": [31, 31]}, {"remove_equipment_ids": [17, 17]},
            {"add_equipment_ids": [31, 999], "remove_equipment_ids": [17]},
            {"add_equipment_ids": [31], "remove_equipment_ids": [17, 999]},
            {"add_equipment_ids": [True]}, {"add_equipment_ids": ["31"]},
            {"add_equipment_ids": [31.0]}, {"add_equipment_ids": None},
            {"add_equipment_ids": [0]}, {"add_equipment_ids": [2147483648]},
            {"add_equipment_ids": [31], "user_id": 99},
        ):
            with self.subTest(payload=payload):
                self.assertEqual(self.client.patch("/user-equipment", json=payload).status_code, 422)
                self.assertEqual(self.rows("user_equipment"), before)

    def test_visibility_and_eligibility_follow_explicit_equipment(self):
        self.assertEqual(self.exercise_ids("/exercises?user_id=99"), [101, 102, 103, 105, 106, 107])
        self.assertEqual(self.exercise_ids(), [101, 102, 103])
        self.change(add_equipment_ids=[31], remove_equipment_ids=[17, 23])
        self.assertEqual(self.exercise_ids(), [105, 106])
        self.change(add_equipment_ids=[45])
        self.assertEqual(self.exercise_ids(), [105, 106, 107])

    def test_empty_selection_has_no_implicit_bodyweight(self):
        self.change(remove_equipment_ids=[17, 23])
        self.assertEqual(self.selected(), [])
        self.assertEqual(self.exercise_ids(), [])
        self.assertEqual(len(self.exercise_ids("/exercises")), 6)

    def test_missing_demo_user_never_creates_account_or_links(self):
        with self.engine.begin() as connection:
            connection.execute(text("DELETE FROM users WHERE user_id=42"))
        before = self.rows("user_equipment")
        for path in ("/user-equipment", "/exercises", "/exercises/eligible"):
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.patch("/user-equipment", json={
            "add_equipment_ids": [31],
        }).status_code, 401)
        self.assertEqual(self.rows("user_equipment"), before)
        self.assertEqual([row["user_id"] for row in self.rows("users")], [99])
        self.assertEqual(self.client.get("/equipment").status_code, 200)

    def check_write_rollback(self, operation):
        before = self.rows("user_equipment")
        observed = []

        def fail_after_write(connection, cursor, statement, parameters, context, many):
            if statement.lstrip().upper().startswith(operation):
                observed.append(True)
                raise OperationalError("injected after real write", {}, Exception("test fault"))

        event.listen(self.engine, "after_cursor_execute", fail_after_write)
        try:
            response = self.client.patch("/user-equipment", json={
                "add_equipment_ids": [31, 45], "remove_equipment_ids": [17, 23],
            })
        finally:
            event.remove(self.engine, "after_cursor_execute", fail_after_write)
        self.assertTrue(observed)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"detail": "Database unavailable."})
        self.assertEqual(self.rows("user_equipment"), before)
        self.assertEqual(self.selected(), [17, 23])

    def test_delete_failure_rolls_back_real_removals(self):
        self.check_write_rollback("DELETE FROM USER_EQUIPMENT")

    def test_insert_failure_rolls_back_both_removals_and_additions(self):
        self.check_write_rollback("INSERT INTO USER_EQUIPMENT")

    def test_overlapping_deltas_preserve_both_requests(self):
        barrier, second_attempt, guard = Barrier(2), Event(), Lock()
        counts = {"attempts": 0, "returned": 0}

        def before_lock(connection, cursor, statement, parameters, context, many):
            if "FROM users WHERE user_id" in statement and "FOR UPDATE" in statement:
                with guard:
                    counts["attempts"] += 1
                    if counts["attempts"] == 2:
                        second_attempt.set()

        def after_lock(connection, cursor, statement, parameters, context, many):
            if "FROM users WHERE user_id" in statement and "FOR UPDATE" in statement:
                with guard:
                    counts["returned"] += 1
                    first = counts["returned"] == 1
                if first and not second_attempt.wait(timeout=4):
                    raise RuntimeError("Second request did not attempt its lock.")

        def request_delta(payload):
            barrier.wait(timeout=10)
            return self.client.patch("/user-equipment", json=payload)

        event.listen(self.engine, "before_cursor_execute", before_lock)
        event.listen(self.engine, "after_cursor_execute", after_lock)
        try:
            with ThreadPoolExecutor(max_workers=2) as workers:
                futures = [workers.submit(request_delta, payload) for payload in (
                    {"add_equipment_ids": [31], "remove_equipment_ids": [17]},
                    {"add_equipment_ids": [45], "remove_equipment_ids": [23]},
                )]
                responses = [future.result(timeout=20) for future in futures]
        finally:
            event.remove(self.engine, "before_cursor_execute", before_lock)
            event.remove(self.engine, "after_cursor_execute", after_lock)
        self.assertEqual(counts, {"attempts": 2, "returned": 2})
        self.assertEqual([response.status_code for response in responses], [200, 200])
        self.assertEqual(self.selected(), [31, 45])
        self.assertEqual(self.exercise_ids(), [105, 106, 107])


def main():
    name = "swp_equipment_test_" + uuid.uuid4().hex
    report = {
        "passed": False, "tests_run": 0,
        "method": "in-process HTTP with real MySQL in a disposable four-table database",
        "rollback_method": "injected application failure after real DELETE/INSERT execution",
        "test_database": name, "test_database_removed": False,
        "source_schema_seed_profile_and_equipment_unchanged": False,
    }
    source_engine = test_engine = None
    owned, before = False, None
    try:
        settings = Settings.load()
        if name == settings.database or not re.fullmatch(r"swp_equipment_test_[0-9a-f]{32}", name):
            raise RuntimeError("Invalid disposable database name.")
        source_engine = create_database_engine(settings)
        before = protected_snapshot(source_engine)
        schema = (ROOT / "database" / "Project_add_Equipment.sql").read_text(encoding="utf-8-sig")
        statements = []
        for table in TABLES:
            match = re.search(r"CREATE TABLE " + table + r"\s*\(.*?\);", schema, re.DOTALL)
            if match is None:
                raise RuntimeError("Missing fixture definition.")
            statements.append(match.group(0))
        with source_engine.connect() as connection:
            report["mysql_version"] = connection.execute(text("SELECT VERSION()")).scalar_one()
            connection.exec_driver_sql(f"CREATE DATABASE `{name}`")
            owned = True
        test_engine = create_database_engine(replace(settings, database=name))
        with test_engine.connect() as connection:
            for statement in statements:
                connection.exec_driver_sql(statement)
            engines = connection.execute(text(
                "SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=:name"
            ), {"name": name}).scalars().all()
            if len(engines) != 4 or any(value.upper() != "INNODB" for value in engines):
                raise RuntimeError("Fixture requires InnoDB.")
        EquipmentMySQLTests.engine = test_engine
        with patch("backend.main.create_database_engine", return_value=test_engine):
            with TestClient(create_app()) as client:
                EquipmentMySQLTests.client = client
                client.headers["Authorization"] = f"Bearer {make_token(42)}"  # fixture user 42
                suite = unittest.defaultTestLoader.loadTestsFromTestCase(EquipmentMySQLTests)
                result = unittest.TextTestRunner(stream=io.StringIO(), verbosity=2).run(suite)
        report.update({
            "tests_run": result.testsRun, "test_checks_passed": result.wasSuccessful(),
            "failed_tests": [test.id().rsplit(".", 1)[-1] for test, _ in result.failures],
            "error_tests": [test.id().rsplit(".", 1)[-1] for test, _ in result.errors],
        })
    except Exception:
        report["error"] = "Check local dependencies, MySQL access, CREATE/DROP privileges, and source schema."
    finally:
        if test_engine is not None:
            test_engine.dispose()
        if owned and source_engine is not None:
            try:
                # Only the validated random name successfully created above is owned.
                with source_engine.connect() as connection:
                    connection.exec_driver_sql(f"DROP DATABASE `{name}`")
                report["test_database_removed"] = True
            except Exception:
                report["cleanup_error"] = "Remove only the named disposable database; cleanup failed."
        if before is not None and source_engine is not None:
            try:
                report["source_schema_seed_profile_and_equipment_unchanged"] = (
                    before == protected_snapshot(source_engine)
                )
            except Exception:
                report["source_check_error"] = "Could not verify source snapshot after tests."
        if source_engine is not None:
            source_engine.dispose()
    report["passed"] = bool(
        report.get("test_checks_passed") and report["tests_run"] == 10
        and report["test_database_removed"]
        and report["source_schema_seed_profile_and_equipment_unchanged"]
    )
    directory = ROOT / "backend" / "test-results"
    directory.mkdir(exist_ok=True)
    destination = directory / (name + ".json")
    destination.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    report["report_file"] = str(destination.relative_to(ROOT))
    print(json.dumps(report, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
