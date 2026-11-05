"""Isolated HTTP contract and failure tests; real SQL behavior is tested separately."""

import unittest
from unittest.mock import MagicMock

from sqlalchemy.exc import OperationalError

from backend.tests.test_profile import client_with_database, user_result


EQUIPMENT = {"equipment_id": 17, "equipment_name": "Fixture", "category": None}
EXERCISE = {
    "exercise_id": 19, "exercise_name": "Fixture move", "muscle_group": None,
    "mechanics": "Legacy", "sfr_category": None, "optimal_rep_min": None,
    "optimal_rep_max": None, "is_stretch": None, "equipment_id": 17,
    "created_by_user_id": None,
}


def rows_result(rows):
    result = MagicMock()
    result.mappings.return_value = rows
    return result


def ids_result(ids):
    result = MagicMock()
    result.scalars.return_value = ids
    return result


class EquipmentTests(unittest.TestCase):
    def test_read_contracts_nullable_fields_and_no_writes(self):
        for path, body, results in (
            ("/equipment", [EQUIPMENT], [rows_result([EQUIPMENT])]),
            ("/user-equipment", [EQUIPMENT], [user_result(), rows_result([EQUIPMENT])]),
            ("/exercises", [EXERCISE], [user_result(), rows_result([EXERCISE])]),
            ("/exercises/eligible", [], [user_result(), rows_result([])]),
        ):
            with self.subTest(path=path), client_with_database(*results) as (client, engine, conn):
                response = client.get(path + "?user_id=999")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), body)
                engine.begin.assert_not_called()
                if path != "/equipment":
                    self.assertEqual(conn.execute.call_args_list[0].args[1],
                                     {"email": "demo@gmail.com"})

    def test_invalid_payloads_do_not_access_database(self):
        invalid = [{}, {"add_equipment_ids": [], "remove_equipment_ids": []},
                   {"add_equipment_ids": [17], "remove_equipment_ids": [17]},
                   {"add_equipment_ids": [17, 17]}, {"remove_equipment_ids": [17, 17]},
                   {"user_id": 42, "add_equipment_ids": [17]},
                   {"equipment_ids": [17]}]
        for key in ("add_equipment_ids", "remove_equipment_ids"):
            invalid.extend({key: value} for value in (
                None, 17, "17", {}, [True], [False], ["17"], [1.5], [17.0],
                [None], [0], [-1], [2147483648], ["1); DROP TABLE equipment;"],
            ))
        with client_with_database() as (client, engine, _):
            for payload in invalid:
                with self.subTest(payload=payload):
                    self.assertEqual(client.patch("/user-equipment", json=payload).status_code, 422)
            engine.begin.assert_not_called()
            engine.connect.assert_not_called()

    def test_unknown_ids_in_either_operation_do_not_write(self):
        for payload in ({"add_equipment_ids": [17, 99]}, {"remove_equipment_ids": [99]}):
            with self.subTest(payload=payload), client_with_database(
                user_result(), ids_result([17] if "add_equipment_ids" in payload else [])
            ) as (client, engine, conn):
                response = client.patch("/user-equipment", json=payload)
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json()["detail"]["equipment_ids"], [99])
                self.assertEqual(conn.execute.call_count, 2)
                self.assertIsNotNone(engine.begin.return_value.__exit__.call_args.args[0])

    def test_patch_preserves_unmentioned_and_only_writes_selected_links(self):
        with client_with_database(
            user_result(), ids_result([17, 23]), ids_result([11, 23]),
            MagicMock(), MagicMock(), rows_result([EQUIPMENT])
        ) as (client, engine, conn):
            response = client.patch("/user-equipment", json={
                "add_equipment_ids": [17], "remove_equipment_ids": [23],
            })
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), [EQUIPMENT])
            calls = conn.execute.call_args_list
            self.assertIn("FOR UPDATE", str(calls[0].args[0]))
            self.assertEqual(calls[3].args[1], {"user_id": 42, "ids": [23]})
            self.assertIn("WHERE user_id=:user_id AND equipment_id IN", str(calls[3].args[0]))
            self.assertEqual(calls[4].args[1], [{"user_id": 42, "equipment_id": 17}])
            self.assertEqual(engine.begin.return_value.__exit__.call_args.args, (None, None, None))

    def test_add_existing_is_noop_without_insert(self):
        with client_with_database(
            user_result(), ids_result([17]), ids_result([17]), rows_result([EQUIPMENT])
        ) as (client, _, conn):
            self.assertEqual(client.patch("/user-equipment", json={
                "add_equipment_ids": [17],
            }).status_code, 200)
            self.assertEqual(conn.execute.call_count, 4)
            self.assertFalse(any("INSERT" in str(call.args[0]) for call in conn.execute.call_args_list))

    def test_missing_demo_user(self):
        for path in ("/user-equipment", "/exercises", "/exercises/eligible"):
            with self.subTest(path=path), client_with_database(user_result(None)) as (client, _, __):
                self.assertEqual(client.get(path).status_code, 404)
        with client_with_database(user_result(None)) as (client, _, conn):
            self.assertEqual(client.patch("/user-equipment", json={
                "add_equipment_ids": [17],
            }).status_code, 404)
            self.assertEqual(conn.execute.call_count, 1)

    def test_query_and_write_failures_exit_transaction_without_success(self):
        error = OperationalError("private SQL", {}, Exception("private credentials"))
        for stage in range(6):
            results = [user_result(), ids_result([17, 23]), ids_result([23]),
                       MagicMock(), MagicMock(), rows_result([EQUIPMENT])]
            results[stage] = error
            with self.subTest(stage=stage), client_with_database(*results) as (client, engine, _):
                response = client.patch("/user-equipment", json={
                    "add_equipment_ids": [17], "remove_equipment_ids": [23],
                })
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.json(), {"detail": "Database unavailable."})
                self.assertIsNotNone(engine.begin.return_value.__exit__.call_args.args[0])
        for path in ("/equipment", "/user-equipment", "/exercises", "/exercises/eligible"):
            with self.subTest(path=path), client_with_database(error) as (client, _, __):
                self.assertEqual(client.get(path).json(), {"detail": "Database unavailable."})

    def test_commit_failure_is_sanitized(self):
        with client_with_database(
            user_result(), ids_result([17]), ids_result([17]), rows_result([EQUIPMENT]),
            commit_error=True,
        ) as (client, _, __):
            response = client.patch("/user-equipment", json={"add_equipment_ids": [17]})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("private", response.text)


if __name__ == "__main__":
    unittest.main()
