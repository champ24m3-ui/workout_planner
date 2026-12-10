"""Program HTTP contracts with fake SQL; real persistence has a separate runner."""

import copy
import unittest
from decimal import Decimal
from unittest.mock import MagicMock

from sqlalchemy.exc import OperationalError

from backend.tests.test_profile import client_with_database, user_result
from backend.tests.test_equipment import rows_result


ITEM = {"exercise_id": 101, "day_order": 1, "exercise_order": 1,
        "target_sets": 3, "rep_min": 8, "rep_max": 12}
CREATE = {"program_name": "Home", "exercises": [ITEM]}
HEADER = {"program_id": 71, "user_id": 42, "program_name": "Home",
          "focus_area": None, "program_type": None, "start_date": None,
          "end_date": None, "status": "ACTIVE"}
JOINED = {**HEADER, "program_exercise_id": 81, **ITEM, "target_weight": None,
          "target_rpe": Decimal("7.5"), "target_rest_seconds": None}


def write_results():
    inserted = MagicMock()
    inserted.lastrowid = 71
    return [user_result(), rows_result([{"exercise_id": 101, "equipment_id": 17,
            "created_by_user_id": None}]), rows_result([{"equipment_id": 17}]),
            inserted, MagicMock(), rows_result([JOINED])]


class ProgramTests(unittest.TestCase):
    def test_create_complete_program_and_decimal_response(self):
        with client_with_database(*write_results()) as (client, _, conn):
            response = client.post("/programs", json=CREATE)
            self.assertEqual(response.status_code, 201)
            body = response.json()
            self.assertEqual(body["program_id"], 71)
            self.assertEqual(body["exercises"][0]["program_id"], 71)
            self.assertEqual(body["exercises"][0]["target_rpe"], "7.5")
            self.assertIsNone(body["exercises"][0]["target_weight"])
            self.assertEqual(conn.execute.call_args_list[0].args[1], {"user_id": 42})

    def test_list_headers_and_detail_read_contract(self):
        with client_with_database(user_result(), rows_result([HEADER])) as (client, _, __):
            response = client.get("/programs?user_id=99")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), [HEADER])
        with client_with_database(user_result(), rows_result([JOINED])) as (client, _, conn):
            response = client.get("/programs/71")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["exercises"][0]["exercise_id"], 101)
            self.assertEqual(conn.execute.call_args_list[1].args[1], {"user_id": 42, "program_id": 71})

    def test_empty_and_nullable_legacy_reads(self):
        with client_with_database(user_result(), rows_result([])) as (client, _, __):
            self.assertEqual(client.get("/programs").json(), [])
        row = {**JOINED, "status": None, "program_name": "", "program_exercise_id": None}
        with client_with_database(user_result(), rows_result([row])) as (client, _, __):
            body = client.get("/programs/71").json()
            self.assertEqual(body["exercises"], [])
            self.assertIsNone(body["status"])

    def test_payload_boundaries_rejected_before_database(self):
        invalid = [{}, {**CREATE, "exercises": []}, {**CREATE, "user_id": 99},
                   {**CREATE, "program_name": "  "}, {**CREATE, "program_name": "a" * 101},
                   {**CREATE, "start_date": "0001-01-01"},
                   {**CREATE, "start_date": "2026-01-02", "end_date": "2026-01-01"},
                   {**CREATE, "start_date": "2026-01-01T00:00:00"},
                   {**CREATE, "start_date": 0}, {**CREATE, "focus_area": 4},
                   {**CREATE, "status": "x" * 21}, {**CREATE, "exercises": [ITEM, ITEM]}]
        for field in ("exercise_id", "day_order", "exercise_order", "target_sets", "rep_min", "rep_max"):
            for value in (True, "1", 1.0, 0, -1, 2147483648, None):
                invalid.append({**CREATE, "exercises": [{**ITEM, field: value}]})
        for field, values in (("target_weight", [-1, 1000, 1.001, True, "10"]),
                              ("target_rpe", [0, 10.1, 7.55, False, "7"]),
                              ("target_rest_seconds", [-1, 1.0, True, "90", 2147483648])):
            invalid.extend({**CREATE, "exercises": [{**ITEM, field: value}]} for value in values)
        invalid.extend([{**CREATE, "exercises": [{**ITEM, "rep_max": 7}]},
                        {**CREATE, "exercises": [{**ITEM, "program_exercise_id": 9}]}])
        with client_with_database() as (client, engine, __):
            for body in invalid:
                with self.subTest(body=body):
                    self.assertEqual(client.post("/programs", json=body).status_code, 422)
            engine.connect.assert_not_called()
            engine.begin.assert_not_called()

    def test_exact_decimal_tokens_and_nonfinite_are_rejected(self):
        with client_with_database() as (client, engine, __):
            for token in ("999.995", "999.99000000000000001", "NaN", "Infinity", "-Infinity", "1e9999"):
                raw = '{"program_name":"Home","exercises":[{"exercise_id":101,"day_order":1,"exercise_order":1,"target_sets":3,"rep_min":8,"rep_max":12,"target_weight":' + token + '}]}'
                with self.subTest(token=token):
                    self.assertEqual(client.post("/programs", content=raw,
                        headers={"content-type": "application/json"}).status_code, 422)
            engine.begin.assert_not_called()

    def test_valid_optional_values_use_decimal_parameters_and_sql_default(self):
        body = copy.deepcopy(CREATE)
        body["exercises"][0].update(target_weight=999.99, target_rpe=10.0, target_rest_seconds=0)
        body.update(program_name=" Home ", start_date="1000-01-01", end_date="9999-12-31")
        with client_with_database(*write_results()) as (client, _, conn):
            self.assertEqual(client.post("/programs", json=body).status_code, 201)
            header_call = conn.execute.call_args_list[3]
            self.assertEqual(header_call.args[1]["program_name"], "Home")
            self.assertNotIn("status", header_call.args[1])
            item = conn.execute.call_args_list[4].args[1][0]
            self.assertEqual(item["target_weight"], Decimal("999.99"))
            self.assertIsInstance(item["target_weight"], Decimal)

    def test_missing_user_program_and_invalid_path(self):
        for path in ("/programs", "/programs/71"):
            with client_with_database(user_result(None)) as (client, _, __):
                self.assertEqual(client.get(path).status_code, 401)
        with client_with_database(user_result(None)) as (client, _, __):
            self.assertEqual(client.post("/programs", json=CREATE).status_code, 401)
        with client_with_database(user_result(), rows_result([])) as (client, _, __):
            response = client.get("/programs/999")
            self.assertEqual(response.status_code, 404)
            self.assertEqual(response.json(), {"detail": "Program not found."})
        with client_with_database() as (client, engine, __):
            for value in ("0", "-1", "2147483648", "1.0", "abc"):
                self.assertEqual(client.get("/programs/" + value).status_code, 422)
            engine.connect.assert_not_called()

    def test_unavailable_hidden_or_incompatible_exercise_has_no_write(self):
        for rows, selected in (([], [17]),
                ([{"exercise_id": 101, "equipment_id": 17, "created_by_user_id": 99}], [17]),
                ([{"exercise_id": 101, "equipment_id": 17, "created_by_user_id": None}], [])):
            with client_with_database(user_result(), rows_result(rows),
                    rows_result([{"equipment_id": x} for x in selected])) as (client, _, conn):
                response = client.post("/programs", json=CREATE)
                self.assertEqual(response.status_code, 422)
                self.assertFalse(any("INSERT" in str(c.args[0]) for c in conn.execute.call_args_list))

    def test_query_write_and_commit_errors_are_sanitized(self):
        error = OperationalError("private SQL", {}, Exception("private secret"))
        for stage in range(6):
            results = write_results()
            results[stage] = error
            with client_with_database(*results) as (client, engine, __):
                response = client.post("/programs", json=CREATE)
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.json(), {"detail": "Database unavailable."})
                self.assertIsNotNone(engine.begin.return_value.__exit__.call_args.args[0])
        with client_with_database(*write_results(), commit_error=True) as (client, _, __):
            self.assertEqual(client.post("/programs", json=CREATE).status_code, 503)
        for path in ("/programs", "/programs/71"):
            with client_with_database(error) as (client, _, __):
                self.assertEqual(client.get(path).json(), {"detail": "Database unavailable."})

    def test_openapi_exposes_request_and_decimal_response(self):
        with client_with_database() as (client, _, __):
            schema = client.get("/openapi.json").json()
            self.assertIn("requestBody", schema["paths"]["/programs"]["post"])
            self.assertIn("ProgramCreate", schema["components"]["schemas"])

    def test_openapi_decimal_inputs_are_numbers_with_real_bounds(self):
        with client_with_database() as (client, _, __):
            schema = client.get("/openapi.json").json()
            props = schema["components"]["schemas"]["PrescriptionCreate"]["properties"]
            for name, minimum, maximum, step in (
                ("target_weight", 0, 999.99, 0.01), ("target_rpe", 1, 10, 0.1),
            ):
                numeric = next(option for option in props[name]["anyOf"] if option.get("type") != "null")
                self.assertEqual(numeric.get("type"), "number")
                self.assertEqual(numeric["minimum"], minimum)
                self.assertEqual(numeric["maximum"], maximum)
                self.assertEqual(numeric["multipleOf"], step)
                self.assertNotIn("ge", numeric)

    def test_unrepresentable_decimal_and_excessive_json_nesting_return_422(self):
        prefix = '{"program_name":"Home","exercises":[{"exercise_id":101,"day_order":1,"exercise_order":1,"target_sets":3,"rep_min":8,"rep_max":12,"target_weight":'
        bodies = [prefix + token + '}]}' for token in (
            "1e9999999999999999999", "1e-9999999999999999999", "0e9999999999999999999")]
        bodies.extend(["[" * 1100 + "0" + "]" * 1100, "{", "null"])
        with client_with_database() as (client, engine, __):
            for index, raw in enumerate(bodies):
                with self.subTest(index=index):
                    try:
                        response = client.post("/programs", content=raw,
                                               headers={"content-type": "application/json"})
                    except Exception as error:
                        self.fail("Invalid numeric/JSON input raised " + type(error).__name__)
                    self.assertEqual(response.status_code, 422)
            engine.begin.assert_not_called()


def scalar(value):
    result = MagicMock()
    result.scalar_one_or_none.return_value = value
    result.scalar_one.return_value = value
    return result


def scalars(values):
    result = MagicMock()
    result.scalars.return_value.all.return_value = values
    return result


def affected(count):
    result = MagicMock()
    result.rowcount = count
    return result


ADD = {"exercise_id": 101, "day_order": 1, "target_sets": 3, "rep_min": 8, "rep_max": 12,
       "target_weight": 20.5}
SECOND = {**JOINED, "program_exercise_id": 82, "exercise_order": 2, "target_weight": Decimal("20.50")}
AVAILABLE = [rows_result([{"exercise_id": 101, "equipment_id": 17, "created_by_user_id": None}]),
             rows_result([{"equipment_id": 17}])]


class ProgramEditTests(unittest.TestCase):
    def test_delete_program_is_one_statement_and_needs_confirm(self):
        with client_with_database(user_result(), affected(1)) as (client, engine, conn):
            response = client.delete("/programs/71?confirm=true")
            self.assertEqual(response.status_code, 204)
            query, parameters = conn.execute.call_args_list[1].args
            self.assertEqual(str(query), "DELETE FROM programs WHERE program_id=:program_id AND user_id=:user_id")
            self.assertEqual(parameters, {"program_id": 71, "user_id": 42})
            self.assertEqual(conn.execute.call_count, 2)  # children handled by the foreign keys
            self.assertEqual(engine.begin.return_value.__exit__.call_args.args, (None, None, None))
        with client_with_database(user_result(), affected(0)) as (client, _, __):
            self.assertEqual(client.delete("/programs/999?confirm=true").status_code, 404)  # missing or not mine
        with client_with_database() as (client, engine, _):
            self.assertEqual(client.delete("/programs/71").status_code, 422)
            self.assertEqual(client.delete("/programs/71?confirm=yes").status_code, 422)
            engine.begin.assert_not_called()

    def test_add_exercise_goes_to_the_end_of_that_day(self):
        results = [user_result(), scalar(71), *AVAILABLE, scalar(2), MagicMock(), rows_result([JOINED, SECOND])]
        with client_with_database(*results) as (client, _, conn):
            response = client.post("/programs/71/exercises", json=ADD)
            self.assertEqual(response.status_code, 201)
            self.assertEqual(len(response.json()["exercises"]), 2)
            calls = conn.execute.call_args_list
            self.assertIn("FOR UPDATE", str(calls[1].args[0]))  # program locked
            self.assertIn("MAX(exercise_order)", str(calls[4].args[0]))
            self.assertEqual(calls[4].args[1], {"program_id": 71, "day_order": 1})
            inserted = calls[5].args[1]
            self.assertEqual((inserted["exercise_order"], inserted["target_weight"]), (2, Decimal("20.5")))

    def test_add_exercise_errors(self):
        with client_with_database(user_result(), scalar(None)) as (client, _, conn):
            self.assertEqual(client.post("/programs/999/exercises", json=ADD).status_code, 404)
        unavailable = [user_result(), scalar(71), rows_result([]), rows_result([{"equipment_id": 17}])]
        with client_with_database(*unavailable) as (client, engine, conn):
            self.assertEqual(client.post("/programs/71/exercises", json=ADD).status_code, 422)
            self.assertFalse(any("INSERT" in str(c.args[0]) for c in conn.execute.call_args_list))
            self.assertIsNotNone(engine.begin.return_value.__exit__.call_args.args[0])  # rolled back
        with client_with_database() as (client, engine, _):
            for body in ({**ADD, "exercise_order": 1}, {**ADD, "rep_min": 13}, {**ADD, "target_weight": "20"},
                         {**ADD, "day_order": 0}, {"exercise_id": 101}):
                self.assertEqual(client.post("/programs/71/exercises", json=body).status_code, 422)
            engine.begin.assert_not_called()

    def test_remove_exercise(self):
        results = [user_result(), scalar(71), scalars([81, 82]), MagicMock(), rows_result([JOINED])]
        with client_with_database(*results) as (client, _, conn):
            response = client.delete("/programs/71/exercises/82")
            self.assertEqual(response.status_code, 200)
            self.assertEqual([i["program_exercise_id"] for i in response.json()["exercises"]], [81])
            query, parameters = conn.execute.call_args_list[3].args
            self.assertIn("DELETE FROM program_exercises", str(query))
            self.assertEqual(parameters, {"item": 82, "program_id": 71})

    def test_remove_exercise_errors(self):
        with client_with_database(user_result(), scalar(71), scalars([81, 82])) as (client, _, conn):
            response = client.delete("/programs/71/exercises/999")  # not in this program
            self.assertEqual(response.json(), {"detail": "Program exercise not found."})
        with client_with_database(user_result(), scalar(71), scalars([81])) as (client, _, conn):
            response = client.delete("/programs/71/exercises/81")
            self.assertEqual(response.status_code, 409)
            self.assertFalse(any("DELETE" in str(c.args[0]) for c in conn.execute.call_args_list))
        with client_with_database(user_result(), scalar(None)) as (client, _, __):
            self.assertEqual(client.delete("/programs/999/exercises/81").status_code, 404)


if __name__ == "__main__":
    unittest.main()
