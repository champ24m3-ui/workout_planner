"""Session HTTP contracts with fake SQL; persistence is checked separately."""

import unittest
from datetime import date
from decimal import Decimal
from unittest.mock import MagicMock

from sqlalchemy.exc import OperationalError

from backend.tests.test_profile import client_with_database, user_result, profile_result
from backend.tests.test_equipment import rows_result


HEADER = {"session_id": 701, "user_id": 42, "program_id": None,
          "session_date": date(2026, 11, 4), "start_time": None, "end_time": None}
ITEM = {"exercise_id": 101, "set_number": 1, "actual_reps": 12}
SET = {"set_log_id": 801, "session_id": 701, "program_exercise_id": None,
       **ITEM, "actual_weight": Decimal("10.25"), "rpe": Decimal("7.5"),
       "rir": None, "actual_rest_seconds": None, "completed": True}
JOINED = {**HEADER, **{k: v for k, v in SET.items() if k != "session_id"}}
EMPTY = {**HEADER, "set_log_id": None}
VISIBLE = {"exercise_id": 101, "created_by_user_id": None}


def insert_result(identity):
    result = MagicMock()
    result.lastrowid = identity
    return result


class SessionTests(unittest.TestCase):
    def test_create_session_with_initial_sets(self):
        with client_with_database(user_result(), rows_result([VISIBLE]),
                insert_result(701), insert_result(801), rows_result([JOINED])) as (client, _, conn):
            response = client.post("/sessions", json={"session_date": "2026-11-04",
                "sets": [{**ITEM, "actual_weight": 10.25, "rpe": 7.5}]})
            self.assertEqual(response.status_code, 201, response.text)
            self.assertEqual(response.json()["sets"][0]["actual_weight"], "10.25")
            self.assertEqual(response.json()["sets"][0]["rpe"], "7.5")
            self.assertEqual(response.json()["session_id"], 701)
            self.assertIn("FOR UPDATE", str(conn.execute.call_args_list[0].args[0]))

    def test_create_empty_then_append_one_set(self):
        with client_with_database(user_result(), insert_result(701),
                rows_result([EMPTY])) as (client, _, __):
            response = client.post("/sessions", json={"session_date": "2026-11-04"})
            self.assertEqual(response.status_code, 201, response.text)
            self.assertEqual(response.json()["sets"], [])
        with client_with_database(user_result(), profile_result(HEADER), rows_result([]),
                rows_result([VISIBLE]), insert_result(801), rows_result([JOINED])) as (client, _, __):
            response = client.post("/sessions/701/sets", json={"sets": [ITEM]})
            self.assertEqual(response.status_code, 201, response.text)
            self.assertEqual(len(response.json()["sets"]), 1)

    def test_read_list_detail_and_empty(self):
        with client_with_database(user_result(), rows_result([HEADER])) as (client, _, conn):
            response = client.get("/sessions?user_id=99")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()[0]["user_id"], 42)
            self.assertIn("session_date DESC", str(conn.execute.call_args_list[1].args[0]))
        for row, count in ((EMPTY, 0), (JOINED, 1)):
            with client_with_database(user_result(), rows_result([row])) as (client, _, conn):
                response = client.get("/sessions/701")
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(len(response.json()["sets"]), count)
                self.assertIn("LEFT JOIN", str(conn.execute.call_args_list[1].args[0]))

    def test_header_patch_and_set_patch_preserve_omitted_fields(self):
        with client_with_database(user_result(), profile_result(HEADER), MagicMock(),
                rows_result([EMPTY])) as (client, _, conn):
            response = client.patch("/sessions/701", json={"end_time": "2026-11-04T18:00:00"})
            self.assertEqual(response.status_code, 200, response.text)
            update = next(c for c in conn.execute.call_args_list if str(c.args[0]).startswith("UPDATE"))
            self.assertNotIn("start_time=", str(update.args[0]))
        with client_with_database(user_result(), profile_result(HEADER), rows_result([SET]),
                MagicMock(), rows_result([JOINED])) as (client, _, conn):
            response = client.patch("/sessions/701/sets/801", json={"actual_reps": 0})
            self.assertEqual(response.status_code, 200, response.text)
            update = next(c for c in conn.execute.call_args_list if str(c.args[0]).startswith("UPDATE"))
            self.assertEqual(update.args[1]["actual_reps"], 0)
            self.assertNotIn("actual_weight=", str(update.args[0]))

    def test_delete_child_and_confirmed_session_are_scoped_and_empty(self):
        for path, results in (
            ("/sessions/701/sets/801", [user_result(), profile_result(HEADER),
                rows_result([SET]), MagicMock()]),
            ("/sessions/701?confirm=true", [user_result(), profile_result(HEADER), MagicMock()]),
        ):
            with client_with_database(*results) as (client, _, conn):
                response = client.delete(path)
                self.assertEqual(response.status_code, 204, response.text)
                self.assertEqual(response.content, b"")
                statement = next(str(c.args[0]) for c in conn.execute.call_args_list
                                 if str(c.args[0]).startswith("DELETE"))
                self.assertIn("session_id", statement)

    def test_confirmation_requires_exact_true_before_database(self):
        with client_with_database() as (client, engine, __):
            for suffix in ("", "?confirm=false", "?confirm=1", "?confirm=True", "?confirm=yes"):
                self.assertEqual(client.delete("/sessions/701" + suffix).status_code, 422)
            engine.begin.assert_not_called()

    def test_invalid_input_rejected_before_database(self):
        invalid = [{}, {"session_date": None}, {"session_date": "0001-01-01"},
                   {"session_date": "2026-11-04", "sets": None},
                   {"session_date": "2026-11-04", "user_id": 99}]
        for field, value in (("start_time", "2026-11-04T12:00:00Z"),
                             ("start_time", "2026-11-04T12:00:00+07:00"),
                             ("start_time", "2026-11-04T12:00:00.123"),
                             ("start_time", "2026-11-03T12:00:00"),
                             ("end_time", "2026-11-03T12:00:00")):
            invalid.append({"session_date": "2026-11-04", field: value})
        for field, value in (("exercise_id", True), ("exercise_id", "101"),
                             ("actual_reps", -1), ("set_number", 0),
                             ("actual_weight", "10"), ("actual_weight", 1.001),
                             ("rpe", 7.55), ("rir", -1), ("completed", 1)):
            invalid.append({"session_date": "2026-11-04", "sets": [{**ITEM, field: value}]})
        invalid.append({"session_date": "2026-11-04", "sets": [ITEM, ITEM]})
        with client_with_database() as (client, engine, __):
            for body in invalid:
                with self.subTest(body=body):
                    self.assertEqual(client.post("/sessions", json=body).status_code, 422)
            for path, body in (("/sessions/701", {}), ("/sessions/701", {"session_date": None}),
                               ("/sessions/701/sets/801", {}),
                               ("/sessions/701/sets/801", {"actual_reps": None})):
                self.assertEqual(client.patch(path, json=body).status_code, 422)
            self.assertEqual(client.post("/sessions/701/sets", json={"sets": []}).status_code, 422)
            engine.begin.assert_not_called()

    def test_post_and_patch_decimal_tokens_are_exact_and_json_safe(self):
        with client_with_database() as (client, engine, __):
            for token in ("999.99000000000000001", "NaN", "Infinity", "1e9999999999999999999"):
                for method, path, template in (
                    ("post", "/sessions", '{"session_date":"2026-11-04","sets":[{"exercise_id":101,"set_number":1,"actual_reps":12,"actual_weight":TOKEN}]}'),
                    ("patch", "/sessions/701/sets/801", '{"actual_weight":TOKEN}'),
                ):
                    response = getattr(client, method)(path, content=template.replace("TOKEN", token),
                        headers={"content-type": "application/json"})
                    self.assertEqual(response.status_code, 422, response.text)
            for method in ("post", "patch"):
                path = "/sessions" if method == "post" else "/sessions/701/sets/801"
                for raw in ("{", "null", "[" * 1100 + "0" + "]" * 1100):
                    self.assertEqual(getattr(client, method)(path, content=raw,
                        headers={"content-type": "application/json"}).status_code, 422)
            engine.begin.assert_not_called()

    def test_missing_user_session_child_and_invalid_paths(self):
        for path in ("/sessions", "/sessions/701"):
            with client_with_database(user_result(None)) as (client, _, __):
                self.assertEqual(client.get(path).status_code, 404)
        with client_with_database(user_result(), rows_result([])) as (client, _, __):
            self.assertEqual(client.get("/sessions/999").json(), {"detail": "Session not found."})
        with client_with_database(user_result(), profile_result(HEADER), rows_result([])) as (client, _, __):
            self.assertEqual(client.delete("/sessions/701/sets/999").status_code, 404)
        with client_with_database() as (client, engine, __):
            for value in ("0", "-1", "1.0", "abc", "2147483648"):
                self.assertEqual(client.get("/sessions/" + value).status_code, 422)
            engine.connect.assert_not_called()

    def test_invalid_references_and_conflicts_cause_no_write(self):
        for rows in ([], [{"exercise_id": 101, "created_by_user_id": 99}]):
            with client_with_database(user_result(), rows_result(rows)) as (client, _, conn):
                response = client.post("/sessions", json={"session_date": "2026-11-04", "sets": [ITEM]})
                self.assertEqual(response.status_code, 422)
                self.assertFalse(any(str(c.args[0]).startswith("INSERT") for c in conn.execute.call_args_list))
        with client_with_database(user_result(), profile_result(HEADER), rows_result([SET])) as (client, _, conn):
            response = client.post("/sessions/701/sets", json={"sets": [ITEM]})
            self.assertEqual(response.status_code, 409, response.text)
            self.assertFalse(any(str(c.args[0]).startswith("INSERT") for c in conn.execute.call_args_list))

    def test_query_and_commit_failures_are_sanitized(self):
        error = OperationalError("private SQL", {}, Exception("private credentials"))
        for method, path, body in (("get", "/sessions", None),
                                    ("post", "/sessions", {"session_date": "2026-11-04"}),
                                    ("delete", "/sessions/701?confirm=true", None)):
            with client_with_database(error) as (client, _, __):
                response = getattr(client, method)(path, **({"json": body} if body else {}))
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.json(), {"detail": "Database unavailable."})
        with client_with_database(user_result(), insert_result(701), rows_result([EMPTY]),
                                  commit_error=True) as (client, _, __):
            self.assertEqual(client.post("/sessions", json={"session_date": "2026-11-04"}).status_code, 503)

    def test_unlink_legacy_planned_child_can_repair_foreign_program_header(self):
        legacy_header = {**HEADER, "program_id": 501}
        legacy_set = {**SET, "program_exercise_id": 605}

        def execute(statement, values):
            sql = str(statement)
            if "FROM users" in sql:
                return user_result()
            if "LEFT JOIN" in sql:
                return rows_result([{**JOINED, "program_id": 501}])
            if "FROM workout_sessions" in sql:
                return profile_result(legacy_header)
            if "FROM set_logs" in sql:
                return rows_result([legacy_set])
            if "FROM programs" in sql:
                return profile_result(None)
            if "FROM exercises" in sql:
                return rows_result([VISIBLE])
            if sql.startswith("UPDATE set_logs"):
                return MagicMock()
            self.fail("Unexpected SQL in legacy unlink fixture: " + sql)

        with client_with_database() as (client, _, conn):
            conn.execute.side_effect = execute
            response = client.patch("/sessions/701/sets/801", json={"program_exercise_id": None})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertIsNone(response.json()["sets"][0]["program_exercise_id"])

    def test_openapi_has_all_routes_numeric_decimal_inputs_and_string_outputs(self):
        with client_with_database() as (client, _, __):
            schema = client.get("/openapi.json").json()
        self.assertIn("delete", schema["paths"].get("/sessions/{session_id}", {}))
        models = schema["components"]["schemas"]
        for model in ("SetCreate", "SetPatch"):
            for name, maximum in (("actual_weight", 999.99), ("rpe", 10)):
                options = models[model]["properties"][name]["anyOf"]
                number = next(x for x in options if x["type"] != "null")
                self.assertEqual(number["type"], "number")
                self.assertEqual(number["maximum"], maximum)
        options = models["SetResponse"]["properties"]["actual_weight"]["anyOf"]
        self.assertEqual({x["type"] for x in options}, {"string", "null"})


if __name__ == "__main__":
    unittest.main()
