"""GET/PUT/DELETE /preferences against a fake database."""

import unittest
from unittest.mock import MagicMock

from sqlalchemy.exc import OperationalError

from backend.tests.test_equipment import rows_result
from backend.tests.test_profile import client_with_database, user_result

ROW = {"exercise_id": 19, "exercise_name": "Goblet squat", "muscle_group": "Legs",
       "equipment_id": 2, "preference_type": "favorite"}


def one_result(row):
    result = MagicMock()
    result.mappings.return_value.one.return_value = row
    return result


class PreferenceTests(unittest.TestCase):
    def test_list(self):
        with client_with_database(user_result(), rows_result([ROW])) as (client, _, conn):
            response = client.get("/preferences")
            self.assertEqual((response.status_code, response.json()), (200, [ROW]))
            self.assertEqual(conn.execute.call_args_list[1].args[1], {"user_id": 42})

    def test_set_inserts_or_switches(self):
        excluded = {**ROW, "preference_type": "excluded"}
        with client_with_database(user_result(), user_result(1), MagicMock(),
                                  one_result(excluded)) as (client, engine, conn):
            response = client.put("/preferences/19", json={"preference_type": "excluded"})
            self.assertEqual((response.status_code, response.json()), (200, excluded))
            upsert = conn.execute.call_args_list[2].args
            self.assertIn("ON DUPLICATE KEY UPDATE", str(upsert[0]))
            self.assertEqual(upsert[1], {"user_id": 42, "exercise_id": 19,
                                         "preference_type": "excluded"})
            engine.begin.assert_called_once()

    def test_set_rejects_bad_input_and_hidden_exercise(self):
        with client_with_database(user_result(), user_result(None)) as (client, _, conn):
            response = client.put("/preferences/19", json={"preference_type": "favorite"})
            self.assertEqual(response.status_code, 404)  # not visible to this user
            self.assertEqual(conn.execute.call_count, 2)  # nothing written
        with client_with_database() as (client, _, conn):
            for body in ({"preference_type": "liked"}, {}, {"preference_type": "favorite", "x": 1}):
                self.assertEqual(client.put("/preferences/19", json=body).status_code, 422)
            self.assertEqual(client.put("/preferences/0", json={"preference_type": "favorite"})
                             .status_code, 422)
            conn.execute.assert_not_called()

    def test_delete_is_idempotent(self):
        with client_with_database(user_result(), MagicMock()) as (client, _, conn):
            self.assertEqual(client.delete("/preferences/19").status_code, 204)
            self.assertEqual(conn.execute.call_args_list[1].args[1],
                             {"user_id": 42, "exercise_id": 19})

    def test_login_and_database_down(self):
        with client_with_database(logged_in=False) as (client, _, conn):
            self.assertEqual(client.get("/preferences").status_code, 401)
            self.assertEqual(client.delete("/preferences/19").status_code, 401)
            conn.execute.assert_not_called()
        with client_with_database(OperationalError("SELECT", {}, Exception("secret"))) as (client, _, __):
            response = client.get("/preferences")
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("secret", response.text)


if __name__ == "__main__":
    unittest.main()
