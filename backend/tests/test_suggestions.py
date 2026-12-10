"""Weight suggestion rules (pure) and GET /programs/{id}/suggestions (fake database)."""

import unittest
from datetime import date
from decimal import Decimal as D

from sqlalchemy.exc import OperationalError

from backend.suggestions import hardest, suggest
from backend.tests.test_equipment import rows_result
from backend.tests.test_profile import client_with_database, user_result
from backend.tests.test_programs import JOINED

BEGINNER = (8, 10, D(8))   # rep_min, rep_max, target_rpe for levels 1-2
FAILURE = (6, 8, D(10))    # levels 3-5


class RuleTests(unittest.TestCase):
    def test_agreed_table(self):
        cases = [
            # weight, reps, rpe, target -> percent, new weight
            (D(60), 12, D(6), BEGINNER, 10, D(66)),      # over rep_max and 2+ below target RPE
            (D(60), 11, D("7.5"), BEGINNER, 5, D(63)),   # over rep_max only
            (D(60), 9, D(7), BEGINNER, 5, D(63)),        # RPE below target only
            (D(60), 9, D(8), BEGINNER, 0, D(60)),        # on target
            (D(60), 6, D(10), BEGINNER, -5, D(57)),      # under rep_min, failure, 5+ reps
            (D(60), 4, D(10), BEGINNER, -10, D(54)),     # under 5 reps at failure
            (D(60), 6, D(9), BEGINNER, 0, D(60)),        # under rep_min but not failure: keep
            (D(60), 9, D(10), FAILURE, 5, D(63)),        # levels 3-5: reps decide
            (D(60), 7, D(10), FAILURE, 0, D(60)),
            (D(60), 5, D(10), FAILURE, -5, D(57)),
            (D(60), 9, None, BEGINNER, 0, D(60)),        # no RPE logged, reps in range
            (D(60), 11, None, BEGINNER, 5, D(63)),
        ]
        for weight, reps, rpe, target, percent, new in cases:
            with self.subTest(reps=reps, rpe=rpe, target=target):
                got = suggest(weight, reps, rpe, *target)
                self.assertEqual(got[:2], (percent, new))
                self.assertTrue(got[2])

    def test_rounding_and_limits(self):
        self.assertEqual(suggest(D("62.5"), 12, D(8), *BEGINNER)[1], D("65.5"))  # 65.625 -> 65.5
        self.assertEqual(suggest(D(4), 12, D(8), *BEGINNER)[1], D("4.5"))  # 4.2 would round to 4
        self.assertEqual(suggest(D(2), 4, D(10), *BEGINNER)[1], D("1.5"))
        self.assertEqual(suggest(D("0.5"), 4, D(10), *BEGINNER)[1], D(0))
        self.assertEqual(suggest(D("999.5"), 12, D(8), *BEGINNER)[1], D("999.5"))
        self.assertEqual(suggest(D(60), 9, D(7), 8, 10, None)[0], 0)  # no target RPE: reps only

    def test_hardest_set_is_the_heaviest_with_fewest_reps(self):
        sets = [{"actual_weight": D(60), "actual_reps": 10, "rpe": D(7)},
                {"actual_weight": D(60), "actual_reps": 8, "rpe": None},
                {"actual_weight": D(50), "actual_reps": 4, "rpe": D(10)}]
        self.assertEqual(hardest(sets), (D(60), 8, D(7)))


LAST = [{"exercise_id": 101, "session_date": date(2026, 12, 8), "actual_weight": D(40),
         "actual_reps": 13, "rpe": D(6)},
        {"exercise_id": 101, "session_date": date(2026, 12, 8), "actual_weight": D(40),
         "actual_reps": 13, "rpe": D(7)}]


class EndpointTests(unittest.TestCase):
    def test_suggestion_per_program_exercise(self):
        program = [JOINED, {**JOINED, "program_exercise_id": 82, "exercise_id": 102}]
        with client_with_database(user_result(), rows_result(program), rows_result(LAST)) as (client, _, conn):
            response = client.get("/programs/71/suggestions")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), [{
                "program_exercise_id": 81, "exercise_id": 101, "last_session_date": "2026-12-08",
                "last_weight": "40", "last_reps": 13, "last_rpe": "7", "change_percent": 5,
                "suggested_weight": "42.0", "reason": response.json()[0]["reason"],
            }])  # over rep_max 12, RPE 7 vs target 7.5 is not 2+ below -> +5%; 102 has no history
            self.assertEqual(conn.execute.call_args_list[2].args[1], {"user_id": 42, "ids": [101, 102]})
            self.assertEqual(conn.commit.call_count, 0)

    def test_not_found_login_and_database_down(self):
        with client_with_database(user_result(), rows_result([])) as (client, _, __):
            self.assertEqual(client.get("/programs/71/suggestions").status_code, 404)
        with client_with_database(logged_in=False) as (client, _, conn):
            self.assertEqual(client.get("/programs/71/suggestions").status_code, 401)
            conn.execute.assert_not_called()
        with client_with_database(user_result(), rows_result([JOINED]),
                                  OperationalError("SELECT", {}, Exception("secret"))) as (client, _, __):
            response = client.get("/programs/71/suggestions")
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("secret", response.text)


if __name__ == "__main__":
    unittest.main()
