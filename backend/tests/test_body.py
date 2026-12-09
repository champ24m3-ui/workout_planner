"""Body weight history against a fake database."""

import unittest
from datetime import datetime
from decimal import Decimal
from unittest.mock import MagicMock

from sqlalchemy.exc import OperationalError

from backend.tests.test_equipment import rows_result
from backend.tests.test_profile import client_with_database, user_result


ROW = {"measurement_id": 7, "measured_at": datetime(2026, 12, 10, 8, 30), "weight_kg": Decimal("66.60")}


def one_result(row):
    result = MagicMock()
    result.mappings.return_value.one.return_value = row
    return result


class BodyMeasurementTests(unittest.TestCase):
    def test_list_newest_first_for_demo_user(self):
        with client_with_database(user_result(), rows_result([ROW])) as (client, engine, conn):
            response = client.get("/body-measurements")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), [{"measurement_id": 7, "measured_at": "2026-12-10T08:30:00",
                                                "weight_kg": "66.60"}])
            query, parameters = conn.execute.call_args_list[1].args
            self.assertIn("ORDER BY measured_at DESC", str(query))
            self.assertEqual(parameters, {"user_id": 42})
            engine.begin.assert_not_called()

    def test_add_inserts_one_row_in_a_transaction(self):
        insert = MagicMock()
        insert.lastrowid = 7
        with client_with_database(user_result(), insert, one_result(ROW)) as (client, engine, conn):
            response = client.post("/body-measurements", json={"weight_kg": 66.6})
            self.assertEqual(response.status_code, 201)
            self.assertEqual(response.json()["weight_kg"], "66.60")
            query, parameters = conn.execute.call_args_list[1].args
            self.assertIn("INSERT INTO body_measurements", str(query))
            self.assertEqual(parameters, {"user_id": 42, "weight_kg": 66.6})
            self.assertEqual(conn.execute.call_args_list[2].args[1], {"measurement_id": 7})
            self.assertEqual(engine.begin.return_value.__exit__.call_args.args, (None, None, None))

    def test_invalid_weight_never_touches_database(self):
        with client_with_database() as (client, engine, _):
            for body in ({}, {"weight_kg": "66"}, {"weight_kg": True}, {"weight_kg": 0},
                         {"weight_kg": 401}, {"weight_kg": 66, "user_id": 1}):
                with self.subTest(body=body):
                    self.assertEqual(client.post("/body-measurements", json=body).status_code, 422)
            engine.begin.assert_not_called()

    def test_database_errors_are_sanitized(self):
        error = OperationalError("INSERT", {}, Exception("secret"))
        with client_with_database(user_result(), error) as (client, engine, _):
            response = client.post("/body-measurements", json={"weight_kg": 70})
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("secret", response.text)
            self.assertIsNotNone(engine.begin.return_value.__exit__.call_args.args[0])


if __name__ == "__main__":
    unittest.main()
