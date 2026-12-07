"""Generator rules (pure) and the preview endpoint (fake database)."""

import random
import unittest

from sqlalchemy.exc import OperationalError

from backend.generator import GeneratorError, build_draft, choose_days, exercises_per_day
from backend.programs import ProgramCreate
from backend.tests.test_equipment import rows_result
from backend.tests.test_profile import client_with_database, profile_result, user_result


PROFILE = {"fitness_level": "Beginner", "primary_goal": "Build muscle",
           "days_per_week": 3, "minutes_per_session": 60}


def exercise(exercise_id, group, mechanics="Compound", **extra):
    return {"exercise_id": exercise_id, "muscle_group": group, "mechanics": mechanics,
            "sfr_category": "Moderate Fatigue", "optimal_rep_max": 12, "is_stretch": False,
            **extra}


CATALOG = [
    exercise(1, "Legs"), exercise(2, "Legs"), exercise(3, "Legs", "Isolation"),
    exercise(4, "Chest"), exercise(5, "Chest", "Isolation"),
    exercise(6, "Back"), exercise(7, "Back"), exercise(8, "Shoulders"),
    exercise(9, "Core", "Isolation"), exercise(10, "Biceps", "Isolation"),
    exercise(11, "Triceps", "Isolation"),
]


def draft(profile=PROFILE, catalog=CATALOG, split="auto", days=None):
    return build_draft(profile, catalog, split, days, random.Random(0))


class ChooseDaysTests(unittest.TestCase):
    def test_auto_follows_the_agreed_table(self):
        self.assertEqual(choose_days("auto", 3), ["full_body"] * 3)
        self.assertEqual(choose_days("auto", 4), ["upper", "lower", "upper", "lower"])
        self.assertEqual(choose_days("auto", 5), ["push", "pull", "legs", "upper", "lower"])
        self.assertEqual(choose_days("auto", 6), ["push", "pull", "legs"] * 2)

    def test_seven_days_keeps_one_rest_day(self):
        self.assertEqual(len(choose_days("auto", 7)), 6)
        self.assertEqual(len(choose_days("full_body", 7)), 6)

    def test_named_styles_repeat_their_cycle(self):
        self.assertEqual(choose_days("upper_lower", 3), ["upper", "lower", "upper"])
        self.assertEqual(choose_days("push_pull_legs", 4), ["push", "pull", "legs", "push"])

    def test_style_needs_enough_days(self):
        with self.assertRaises(GeneratorError):
            choose_days("upper_lower", 1)
        with self.assertRaises(GeneratorError):
            choose_days("push_pull_legs", 2)

    def test_custom_days_win_over_split(self):
        self.assertEqual(choose_days("upper_lower", 3, ["lower", "upper", "lower"]),
                         ["lower", "upper", "lower"])

    def test_custom_days_are_checked(self):
        with self.assertRaises(GeneratorError):
            choose_days("auto", 2, ["legs", "legs", "legs"])  # more than days_per_week
        with self.assertRaises(GeneratorError):
            choose_days("auto", 3, [])
        with self.assertRaises(GeneratorError):
            choose_days("auto", 3, ["arms"])
        with self.assertRaises(GeneratorError):
            choose_days("bro_split", 3)


class BuildDraftTests(unittest.TestCase):
    def test_draft_is_a_valid_post_programs_body(self):
        result = draft()
        ProgramCreate.model_validate(result["program"])  # raises if POST /programs would reject it
        self.assertEqual(result["program"]["program_type"], "Full/Full/Full")
        self.assertEqual([d["day_type"] for d in result["days"]], ["full_body"] * 3)

    def test_prescription_follows_goal_and_first_load_is_unknown(self):
        items = draft({**PROFILE, "primary_goal": "Lose fat"})["program"]["exercises"]
        self.assertTrue(all((i["target_sets"], i["rep_min"], i["rep_max"], i["target_rest_seconds"])
                            == (3, 10, 12, 120) for i in items))
        self.assertTrue(all(i["target_weight"] is None for i in items))

    def test_exercise_count_follows_minutes(self):
        self.assertEqual(exercises_per_day(60), 5)
        self.assertEqual(exercises_per_day(20), 3)
        self.assertEqual(exercises_per_day(200), 8)
        items = draft()["program"]["exercises"]
        self.assertEqual(len([i for i in items if i["day_order"] == 1]), 5)

    def test_day_type_decides_muscle_groups_and_no_repeats_in_a_day(self):
        groups = {e["exercise_id"]: e["muscle_group"] for e in CATALOG}
        result = draft(days=["lower", "upper", "lower"])
        self.assertEqual(result["split"], "custom")
        for item in result["program"]["exercises"]:
            if item["day_order"] in (1, 3):
                self.assertIn(groups[item["exercise_id"]], ("Legs", "Core"))
        for day in (1, 2, 3):
            ids = [i["exercise_id"] for i in result["program"]["exercises"] if i["day_order"] == day]
            self.assertEqual(len(ids), len(set(ids)))

    def test_compound_comes_first(self):
        first = draft(days=["legs"])["program"]["exercises"][0]
        self.assertIn(first["exercise_id"], (1, 2))

    def test_filters_stretch_holds_and_hard_lifts_for_beginners(self):
        catalog = [exercise(1, "Legs", is_stretch=True),
                   exercise(2, "Legs", optimal_rep_max=1),
                   exercise(3, "Legs", sfr_category="Very High Fatigue"),
                   exercise(4, "Legs")]
        items = draft(catalog=catalog, days=["legs"])["program"]["exercises"]
        self.assertEqual([i["exercise_id"] for i in items], [4])
        advanced = draft({**PROFILE, "fitness_level": "Advanced"}, catalog, days=["legs"])
        self.assertEqual({i["exercise_id"] for i in advanced["program"]["exercises"]}, {3, 4})

    def test_clear_errors(self):
        with self.assertRaises(GeneratorError):
            draft(catalog=[])  # no equipment selected
        with self.assertRaises(GeneratorError):
            draft(catalog=[exercise(1, "Legs")], days=["pull"])  # nothing for a pull day
        with self.assertRaises(GeneratorError):
            draft({**PROFILE, "days_per_week": None})


class PreviewEndpointTests(unittest.TestCase):
    def results(self, profile=PROFILE):
        return user_result(), profile_result(profile), rows_result(CATALOG)

    def test_preview_reads_and_returns_draft(self):
        with client_with_database(*self.results()) as (client, engine, conn):
            response = client.post("/programs/generate/preview", json={"split": "auto"})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.json()["days"]), 3)
            self.assertEqual(conn.execute.call_count, 3)  # user, profile, eligible exercises
            engine.begin.assert_not_called()  # read-only: no transaction, nothing saved

    def test_empty_body_means_auto(self):
        with client_with_database(*self.results()) as (client, _, __):
            self.assertEqual(client.post("/programs/generate/preview").status_code, 200)

    def test_errors(self):
        with client_with_database(*self.results({**PROFILE, "days_per_week": 1})) as (client, _, __):
            response = client.post("/programs/generate/preview", json={"split": "upper_lower"})
            self.assertEqual(response.status_code, 422)
            self.assertIn("2", response.json()["detail"])
        with client_with_database(user_result(), profile_result(None)) as (client, _, __):
            self.assertEqual(client.post("/programs/generate/preview").status_code, 404)
        with client_with_database(*self.results()) as (client, _, __):
            bad = client.post("/programs/generate/preview", json={"days": ["arms"]})
            self.assertEqual(bad.status_code, 422)
        with client_with_database(OperationalError("SELECT", {}, Exception("secret"))) as (client, _, __):
            response = client.post("/programs/generate/preview")
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("secret", response.text)


if __name__ == "__main__":
    unittest.main()
