"""Session acceptance on an owned synthetic MySQL fixture; never reset source."""

import io
import json
import re
import sys
import unittest
import uuid
from dataclasses import replace
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import event, text
from sqlalchemy.exc import OperationalError

from backend.auth import make_token
from backend.config import Settings
from backend.database import create_database_engine
from backend.main import create_app
from backend.verify_equipment_mysql import EquipmentMySQLTests
from backend.verify_program_mysql import ROOT, SOURCE_KEYS, ProgramMySQLTests, protected_snapshot


TABLES = ("users", "equipment", "user_equipment", "exercises", "programs",
          "program_exercises", "workout_sessions", "set_logs")
ITEM = {"exercise_id": 101, "set_number": 1, "actual_reps": 12}
PAYLOAD = {"session_date": "2026-11-04", "sets": [ITEM]}


class SessionMySQLTests(unittest.TestCase):
    engine = None
    client = None
    coordinated = ProgramMySQLTests.coordinated

    def setUp(self):
        with self.engine.begin() as connection:
            for table in ("set_logs", "workout_sessions", "program_exercises", "programs"):
                connection.execute(text("DELETE FROM " + table))
        EquipmentMySQLTests.setUp(self)
        with self.engine.begin() as connection:
            connection.execute(text(
                "INSERT INTO programs(program_id,user_id,program_name) VALUES "
                "(501,99,'Other fixture'),(502,42,'Own fixture'),(503,42,'Second fixture')"
            ))
            connection.execute(text(
                "INSERT INTO program_exercises(program_exercise_id,program_id,exercise_id,"
                "day_order,exercise_order,target_sets,rep_min,rep_max) VALUES "
                "(601,502,101,1,1,3,8,12),(602,502,101,2,1,3,8,12),"
                "(603,503,102,1,1,3,8,12),(604,501,104,1,1,3,8,12)"
            ))
            connection.execute(text(
                "INSERT INTO workout_sessions(session_id,user_id,program_id,session_date) "
                "VALUES (901,99,501,'2026-11-01'),(902,42,NULL,'2026-11-02')"
            ))
            connection.execute(text(
                "INSERT INTO set_logs(set_log_id,session_id,exercise_id,set_number,actual_reps) "
                "VALUES (1001,901,104,1,9)"
            ))

    def rows(self, table):
        with self.engine.connect() as connection:
            return [dict(row) for row in connection.execute(text(
                "SELECT * FROM " + table + " ORDER BY " + SOURCE_KEYS[table]
            )).mappings()]

    def snapshot(self):
        return {table: self.rows(table) for table in TABLES}

    def create(self, payload=None):
        response = self.client.post("/sessions", json=PAYLOAD if payload is None else payload)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_retrospective_batch_exact_values_defaults_and_read_order(self):
        body = self.create({"session_date": "2026-11-04", "sets": [
            {**ITEM, "set_number": 3, "actual_weight": 999.99, "rpe": 10.0},
            {**ITEM, "set_number": 1, "actual_weight": None, "completed": None,
             "actual_reps": 0, "rir": 0, "actual_rest_seconds": 0},
            {**ITEM, "exercise_id": 103, "completed": False},
        ]})
        self.assertEqual(body["user_id"], 42)
        self.assertEqual([x["set_number"] for x in body["sets"]], [3, 1, 1])
        self.assertEqual(body["sets"][0]["actual_weight"], "999.99")
        self.assertEqual(body["sets"][0]["rpe"], "10.0")
        self.assertTrue(body["sets"][0]["completed"])
        self.assertIsNone(body["sets"][1]["completed"])
        self.assertIsNone(body["sets"][1]["actual_weight"])
        self.assertFalse(body["sets"][2]["completed"])
        self.assertEqual(self.client.get(f'/sessions/{body["session_id"]}').json(), body)
        listed = self.client.get("/sessions").json()
        self.assertEqual([x["session_id"] for x in listed], [body["session_id"], 902])
        rows = [x for x in self.rows("set_logs") if x["session_id"] == body["session_id"]]
        self.assertEqual(len(rows), 3)
        self.assertEqual(str(rows[0]["actual_weight"]), "999.99")

    def test_live_mixed_entry_end_and_later_edits_preserve_omissions(self):
        body = self.create({"session_date": "2026-11-04", "start_time": "2026-11-04T23:50:00"})
        self.assertEqual(body["sets"], [])
        path = f'/sessions/{body["session_id"]}'
        self.assertEqual(self.client.post(path + "/sets", json={"sets": [ITEM]}).status_code, 201)
        end = self.client.patch(path, json={"end_time": "2026-11-05T00:20:00"})
        self.assertEqual(end.status_code, 200, end.text)
        set_id = end.json()["sets"][0]["set_log_id"]
        edited = self.client.patch(path + f"/sets/{set_id}", json={"actual_weight": 10.25, "actual_reps": 0})
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual(edited.json()["sets"][0]["actual_weight"], "10.25")
        self.assertTrue(edited.json()["sets"][0]["completed"])
        self.assertEqual(self.client.post(path + "/sets", json={"sets": [
            {**ITEM, "set_number": 2}, {**ITEM, "set_number": 4}]}).status_code, 201)
        latest = self.client.get(path).json()
        self.assertEqual([x["set_number"] for x in latest["sets"]], [1, 2, 4])
        self.assertEqual(latest["start_time"], "2026-11-04T23:50:00")
        self.assertEqual(latest["end_time"], "2026-11-05T00:20:00")

    def test_planned_ad_hoc_and_repeated_exercise_positions(self):
        body = self.create({**PAYLOAD, "program_id": 502, "sets": [
            {**ITEM, "program_exercise_id": 601},
            {**ITEM, "program_exercise_id": 602}, ITEM]})
        self.assertEqual(len(body["sets"]), 3)
        before = self.snapshot()
        for program, item in ((None, {**ITEM, "program_exercise_id": 601}),
                              (501, ITEM), (999999, ITEM),
                              (502, {**ITEM, "program_exercise_id": 603}),
                              (502, {**ITEM, "exercise_id": 102, "program_exercise_id": 601}),
                              (502, {**ITEM, "program_exercise_id": 999999})):
            response = self.client.post("/sessions", json={**PAYLOAD,
                "program_id": program, "sets": [item]})
            self.assertEqual(response.status_code, 422, response.text)
            self.assertEqual(before, self.snapshot())

    def test_unknown_hidden_and_unselected_equipment_history(self):
        before = self.snapshot()
        for identity in (104, 999999):
            response = self.client.post("/sessions", json={**PAYLOAD,
                "sets": [ITEM, {**ITEM, "exercise_id": identity}]})
            self.assertEqual(response.status_code, 422)
            self.assertEqual(before, self.snapshot())
        # Barbell is not selected, but actual past results may still be recorded.
        self.assertEqual(self.create({**PAYLOAD, "sets": [{**ITEM, "exercise_id": 105}]})
                         ["sets"][0]["exercise_id"], 105)

    def test_owner_and_parent_scoping_for_all_operations(self):
        body = self.create()
        set_id = body["sets"][0]["set_log_id"]
        before = self.snapshot()
        for method, path, payload in (
            ("get", "/sessions/901", None), ("patch", "/sessions/901", {"end_time": None}),
            ("post", "/sessions/901/sets", {"sets": [ITEM]}),
            ("patch", "/sessions/901/sets/1001", {"actual_reps": 1}),
            ("delete", "/sessions/901/sets/1001", None),
            ("delete", "/sessions/901?confirm=true", None),
            ("patch", f"/sessions/902/sets/{set_id}", {"actual_reps": 1}),
            ("delete", f"/sessions/902/sets/{set_id}", None),
        ):
            response = getattr(self.client, method)(path, **({"json": payload} if payload else {}))
            self.assertEqual(response.status_code, 404, response.text)
            self.assertEqual(before, self.snapshot())
        own_missing = self.client.get("/sessions/999999").json()
        self.assertEqual(self.client.get("/sessions/901").json(), own_missing)

    def test_duplicate_batch_append_patch_and_legacy_duplicate_edits(self):
        body = self.create({**PAYLOAD, "sets": [ITEM, {**ITEM, "set_number": 3}]})
        path = f'/sessions/{body["session_id"]}'
        before = self.snapshot()
        self.assertEqual(self.client.post("/sessions", json={**PAYLOAD, "sets": [ITEM, ITEM]}).status_code, 422)
        self.assertEqual(self.client.post(path + "/sets", json={"sets": [ITEM]}).status_code, 409)
        child = path + f'/sets/{body["sets"][1]["set_log_id"]}'
        self.assertEqual(self.client.patch(child, json={"set_number": 1}).status_code, 409)
        self.assertEqual(before, self.snapshot())
        with self.engine.begin() as connection:
            connection.execute(text(
                "INSERT INTO set_logs(session_id,exercise_id,set_number,actual_reps) VALUES (:id,101,1,5)"
            ), {"id": body["session_id"]})
        changed = self.client.patch(child, json={"actual_reps": 20})
        self.assertEqual(changed.status_code, 200, changed.text)
        duplicate_id = body["sets"][0]["set_log_id"]
        self.assertEqual(self.client.patch(path + f"/sets/{duplicate_id}", json={"actual_reps": 0}).status_code, 200)
        self.assertEqual(len(self.client.get(path).json()["sets"]), 3)

    def test_time_boundaries_merged_validation_and_explicit_clears(self):
        body = self.create({"session_date": "2026-11-04", "start_time": "2026-11-04T18:00:00",
                            "end_time": "2026-11-04T19:00:00"})
        path = f'/sessions/{body["session_id"]}'
        before = self.snapshot()
        for payload in ({"end_time": "2026-11-04T17:59:59"}, {"session_date": "2026-11-03"},
                        {"start_time": "2026-11-04T18:00:00Z"}, {"start_time": None, "end_time": "2026-11-03T18:00:00"}):
            self.assertEqual(self.client.patch(path, json=payload).status_code, 422)
            self.assertEqual(before, self.snapshot())
        response = self.client.patch(path, json={"session_date": "2026-11-03", "start_time": "2026-11-03T18:00:00"})
        self.assertEqual(response.status_code, 200, response.text)
        response = self.client.patch(path, json={"start_time": None, "end_time": None})
        self.assertIsNone(response.json()["start_time"])
        self.assertIsNone(response.json()["end_time"])
        for day in ("1000-01-01", "9999-12-31"):
            self.create({"session_date": day, "end_time": day + "T23:59:59"})

    def test_program_changes_validate_retained_links_without_silent_unlink(self):
        body = self.create({**PAYLOAD, "program_id": 502,
                            "sets": [{**ITEM, "program_exercise_id": 601}]})
        path = f'/sessions/{body["session_id"]}'
        before = self.snapshot()
        for program in (None, 503, 501):
            self.assertEqual(self.client.patch(path, json={"program_id": program}).status_code, 422)
            self.assertEqual(before, self.snapshot())
        child = path + f'/sets/{body["sets"][0]["set_log_id"]}'
        self.assertEqual(self.client.patch(child, json={"program_exercise_id": None}).status_code, 200)
        self.assertEqual(self.client.patch(path, json={"program_id": 503}).status_code, 200)
        response = self.client.patch(child, json={"exercise_id": 102, "program_exercise_id": 603})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["sets"][0]["exercise_id"], 102)

    def test_legacy_foreign_program_blocks_new_reference_writes(self):
        # A legacy/external inconsistent header must not authorize new planned sets.
        with self.engine.begin() as connection:
            connection.execute(text(
                "INSERT INTO program_exercises(program_exercise_id,program_id,exercise_id,"
                "day_order,exercise_order,target_sets,rep_min,rep_max) VALUES (605,501,101,2,1,3,8,12)"
            ))
            connection.execute(text(
                "INSERT INTO workout_sessions(session_id,user_id,program_id,session_date) "
                "VALUES (903,42,501,'2026-11-04')"
            ))
            connection.execute(text(
                "INSERT INTO set_logs(set_log_id,session_id,exercise_id,set_number,actual_reps) "
                "VALUES (1002,903,101,2,12)"
            ))
        before = self.snapshot()
        response = self.client.post("/sessions/903/sets", json={"sets": [
            {**ITEM, "program_exercise_id": 605}]})
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(before, self.snapshot())
        response = self.client.patch("/sessions/903/sets/1002", json={"program_exercise_id": 605})
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(before, self.snapshot())
        # Existing result-only editing is still allowed, without reclassifying history.
        self.assertEqual(self.client.patch("/sessions/903/sets/1002", json={"actual_reps": 9}).status_code, 200)
        with self.engine.begin() as connection:
            connection.execute(text(
                "INSERT INTO set_logs(set_log_id,session_id,program_exercise_id,exercise_id,"
                "set_number,actual_reps) VALUES (1003,903,605,101,4,12)"
            ))
        # Preserve the old child while repairing the legacy invalid program linkage.
        response = self.client.patch("/sessions/903/sets/1003", json={"program_exercise_id": None})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.client.patch("/sessions/903", json={"program_id": None}).status_code, 200)
        child = next(x for x in self.client.get("/sessions/903").json()["sets"] if x["set_log_id"] == 1003)
        self.assertEqual(child["actual_reps"], 12)
        self.assertIsNone(child["program_exercise_id"])

    def test_result_only_history_edits_after_equipment_and_visibility_changes(self):
        body = self.create({**PAYLOAD, "sets": [{**ITEM, "exercise_id": 103}]})
        self.assertEqual(self.client.patch("/user-equipment", json={"remove_equipment_ids": [23]}).status_code, 200)
        with self.engine.begin() as connection:
            connection.execute(text("UPDATE exercises SET created_by_user_id=99 WHERE exercise_id=103"))
        path = f'/sessions/{body["session_id"]}/sets/{body["sets"][0]["set_log_id"]}'
        response = self.client.patch(path, json={"actual_reps": 9, "completed": False})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["sets"][0]["actual_reps"], 9)
        self.assertEqual(self.client.patch(path, json={"exercise_id": 104}).status_code, 422)
        self.assertEqual(self.client.get(f'/sessions/{body["session_id"]}').status_code, 200)

    def test_exact_decimals_and_invalid_patch_leave_database_intact(self):
        body = self.create()
        path = f'/sessions/{body["session_id"]}/sets/{body["sets"][0]["set_log_id"]}'
        before = self.snapshot()
        for raw in ('{"actual_weight":999.99000000000000001}', '{"rpe":7.55}',
                    '{"actual_weight":1e9999999999999999999}', '{"completed":1}',
                    '{"actual_reps":null}', '{"session_id":902}', '{}'):
            response = self.client.patch(path, content=raw, headers={"content-type": "application/json"})
            self.assertEqual(response.status_code, 422, response.text)
            self.assertEqual(before, self.snapshot())
        response = self.client.patch(path, json={"actual_weight": 999.99, "rpe": 10, "completed": None})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["sets"][0]["actual_weight"], "999.99")
        self.assertIsNone(response.json()["sets"][0]["completed"])

    def test_confirmed_cascade_and_single_set_deletion_preserve_other_data(self):
        body = self.create({**PAYLOAD, "program_id": 502, "sets": [
            {**ITEM, "program_exercise_id": 601}, {**ITEM, "set_number": 3}]})
        path = f'/sessions/{body["session_id"]}'
        before = self.snapshot()
        for suffix in ("", "?confirm=false", "?confirm=1", "?confirm=True"):
            self.assertEqual(self.client.delete(path + suffix).status_code, 422)
            self.assertEqual(before, self.snapshot())
        child = path + f'/sets/{body["sets"][0]["set_log_id"]}'
        response = self.client.delete(child)
        self.assertEqual((response.status_code, response.content), (204, b""))
        self.assertEqual([x["set_number"] for x in self.client.get(path).json()["sets"]], [3])
        self.assertEqual(self.client.delete(child).status_code, 404)
        self.assertEqual(self.client.delete(path + "?confirm=true").status_code, 204)
        self.assertEqual(self.client.delete(path + "?confirm=true").status_code, 404)
        self.assertEqual(self.rows("workout_sessions"), [x for x in before["workout_sessions"]
                                                       if x["session_id"] != body["session_id"]])
        self.assertEqual(self.rows("set_logs"), [x for x in before["set_logs"]
                                               if x["session_id"] != body["session_id"]])
        for table in TABLES[:-2]:
            self.assertEqual(before[table], self.rows(table))

    def test_rollback_after_actual_insert_update_and_cascading_delete(self):
        body = self.create()
        path = f'/sessions/{body["session_id"]}'
        child = path + f'/sets/{body["sets"][0]["set_log_id"]}'
        cases = [
            ("INSERT INTO workout_sessions ", lambda: self.client.post("/sessions", json=PAYLOAD), 1),
            ("INSERT INTO set_logs ", lambda: self.client.post("/sessions", json={**PAYLOAD, "sets": [
                ITEM, {**ITEM, "set_number": 2}]}), 2),
            ("INSERT INTO set_logs ", lambda: self.client.post(path + "/sets", json={"sets": [
                {**ITEM, "set_number": 2}, {**ITEM, "set_number": 3}]}), 2),
            ("UPDATE workout_sessions ", lambda: self.client.patch(path, json={"end_time": "2026-11-04T20:00:00"}), 1),
            ("UPDATE set_logs ", lambda: self.client.patch(child, json={"actual_reps": 1}), 1),
            ("DELETE FROM set_logs ", lambda: self.client.delete(child), 1),
            ("DELETE FROM workout_sessions ", lambda: self.client.delete(path + "?confirm=true"), 1),
        ]
        for prefix, operation, nth in cases:
            before = self.snapshot()
            state = {"writes": 0}

            def fail_after_write(conn, cursor, statement, parameters, context, many):
                if statement.startswith(prefix):
                    state["writes"] += 1
                    if state["writes"] == nth:
                        raise OperationalError("synthetic injected error", {}, Exception("fixture"))

            event.listen(self.engine, "after_cursor_execute", fail_after_write)
            try:
                response = operation()
                self.assertEqual(response.status_code, 503, response.text)
            finally:
                event.remove(self.engine, "after_cursor_execute", fail_after_write)
            self.assertEqual(state["writes"], nth)
            self.assertEqual(before, self.snapshot())

    def test_concurrent_duplicate_and_nonoverlapping_appends(self):
        body = self.create({"session_date": "2026-11-04"})
        path = f'/sessions/{body["session_id"]}/sets'
        responses = self.coordinated(
            lambda: self.client.post(path, json={"sets": [ITEM]}),
            lambda: self.client.post(path, json={"sets": [ITEM]}))
        self.assertEqual([r.status_code for r in responses], [201, 409])
        responses = self.coordinated(
            lambda: self.client.post(path, json={"sets": [{**ITEM, "set_number": 2}]}),
            lambda: self.client.post(path, json={"sets": [{**ITEM, "set_number": 3}]}))
        self.assertEqual([r.status_code for r in responses], [201, 201])
        self.assertEqual(len(self.client.get(f'/sessions/{body["session_id"]}').json()["sets"]), 3)

    def test_concurrent_partial_set_edits_merge_current_values(self):
        body = self.create()
        path = f'/sessions/{body["session_id"]}/sets/{body["sets"][0]["set_log_id"]}'
        responses = self.coordinated(
            lambda: self.client.patch(path, json={"actual_reps": 9}),
            lambda: self.client.patch(path, json={"actual_weight": 20.25}))
        self.assertEqual([r.status_code for r in responses], [200, 200])
        item = responses[1].json()["sets"][0]
        self.assertEqual((item["actual_reps"], item["actual_weight"]), (9, "20.25"))

    def test_delete_before_append_returns_404_without_resurrection(self):
        body = self.create()
        path = f'/sessions/{body["session_id"]}'
        responses = self.coordinated(
            lambda: self.client.delete(path + "?confirm=true"),
            lambda: self.client.post(path + "/sets", json={"sets": [{**ITEM, "set_number": 2}]}))
        self.assertEqual([r.status_code for r in responses], [204, 404])
        self.assertFalse(any(x["session_id"] == body["session_id"] for x in self.rows("set_logs")))

    def test_append_before_delete_cascades_all_committed_children(self):
        body = self.create()
        path = f'/sessions/{body["session_id"]}'
        responses = self.coordinated(
            lambda: self.client.post(path + "/sets", json={"sets": [{**ITEM, "set_number": 2}]}),
            lambda: self.client.delete(path + "?confirm=true"))
        self.assertEqual([r.status_code for r in responses], [201, 204])
        self.assertEqual(len(responses[0].json()["sets"]), 2)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(len(self.rows("set_logs")), 1)  # Other owner's child survives.

    def test_missing_demo_user_and_empty_legacy_session(self):
        self.assertEqual(self.client.get("/sessions/902").json()["sets"], [])
        with self.engine.begin() as connection:
            connection.execute(text("DELETE FROM users WHERE user_id=42"))
        before = self.snapshot()
        for method, path, payload in (("get", "/sessions", None), ("get", "/sessions/901", None),
            ("post", "/sessions", PAYLOAD), ("patch", "/sessions/902", {"end_time": None}),
            ("delete", "/sessions/901?confirm=true", None)):
            response = getattr(self.client, method)(path, **({"json": payload} if payload else {}))
            self.assertEqual(response.status_code, 401, response.text)
        self.assertEqual(before, self.snapshot())


def main():
    name = "swp_session_test_" + uuid.uuid4().hex
    report = {"passed": False, "tests_run": 0, "test_database": name,
              "test_database_removed": False, "source_schema_and_data_unchanged": False,
              "method": "in-process HTTP with real MySQL and synthetic eight-table fixture",
              "rollback_method": "injected errors after real INSERT/UPDATE/DELETE including cascade"}
    source_engine = fixture_engine = None
    owned, before = False, None
    try:
        settings = Settings.load()
        if name == settings.database or not re.fullmatch(r"swp_session_test_[0-9a-f]{32}", name):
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
        SessionMySQLTests.engine = fixture_engine
        with patch("backend.main.create_database_engine", return_value=fixture_engine):
            with TestClient(create_app()) as client:
                SessionMySQLTests.client = client
                client.headers["Authorization"] = f"Bearer {make_token(42)}"  # fixture user 42
                result = unittest.TextTestRunner(stream=io.StringIO(), verbosity=2).run(
                    unittest.defaultTestLoader.loadTestsFromTestCase(SessionMySQLTests))
        report.update(tests_run=result.testsRun, test_checks_passed=result.wasSuccessful(),
                      failed_tests=[test.id().rsplit(".", 1)[-1] for test, _ in result.failures],
                      error_tests=[test.id().rsplit(".", 1)[-1] for test, _ in result.errors])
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
    expected = unittest.defaultTestLoader.loadTestsFromTestCase(SessionMySQLTests).countTestCases()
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
