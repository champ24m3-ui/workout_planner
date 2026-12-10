"""Generator rules (pure) and the preview endpoint (fake database)."""

import json
import random
import unittest
from datetime import date
from decimal import Decimal

from sqlalchemy.exc import OperationalError

from backend.generate_api import body_of
from backend.generator import (GeneratorError, build_draft, choose_days, effective_weight,
                               exercises_per_day, starting_weight, working_weight)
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


def as_request_json(program):
    """Round-trip like the browser -> POST /programs (its route parses decimals as Decimal)."""
    return json.loads(json.dumps(program), parse_float=Decimal)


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

    def test_rest_follows_goal_and_first_load_is_unknown(self):
        items = draft({**PROFILE, "primary_goal": "Lose fat"})["program"]["exercises"]
        self.assertTrue(all((i["target_sets"], i["rep_min"], i["rep_max"], i["target_rpe"],
                             i["target_rest_seconds"]) == (3, 8, 10, 8, 120) for i in items))
        self.assertTrue(all(i["target_weight"] is None for i in items))

    def test_sets_and_reps_follow_level_and_program_days(self):
        def first(profile, days=None):
            i = draft({**PROFILE, **profile}, days=days)["program"]["exercises"][0]
            return i["target_sets"], i["rep_min"], i["rep_max"], i["target_rpe"]

        for level in ("Beginner", "Novice"):  # levels 1-2: 3 x 8-10 @ RPE 8 whatever the days
            self.assertEqual(first({"fitness_level": level}), (3, 8, 10, 8))
            self.assertEqual(first({"fitness_level": level, "days_per_week": 1}), (3, 8, 10, 8))
        for level in ("Intermediate", "Advanced", "Expert"):  # levels 3-5: to failure
            self.assertEqual(first({"fitness_level": level}), (2, 6, 8, 10))
            self.assertEqual(first({"fitness_level": level, "days_per_week": 2}), (3, 6, 8, 10))
        # program days count, not the profile: 4 in profile but a 2-day custom plan -> 3 sets
        self.assertEqual(first({"fitness_level": "Advanced", "days_per_week": 4},
                               ["upper", "lower"]), (3, 6, 8, 10))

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

    def test_favorite_is_picked_first_in_its_muscle_group(self):
        catalog = [{**e, "is_favorite": e["exercise_id"] == 3} for e in CATALOG]
        for seed in range(5):
            first = build_draft(PROFILE, catalog, "auto", ["legs"],
                                random.Random(seed))["program"]["exercises"][0]
            self.assertEqual(first["exercise_id"], 3)  # isolation favorite beats compounds 1, 2

    def test_filters_stretch_holds_and_hard_lifts_for_beginners(self):
        catalog = [exercise(1, "Legs", is_stretch=True),
                   exercise(2, "Legs", optimal_rep_max=1),
                   exercise(3, "Legs", sfr_category="Very High Fatigue"),
                   exercise(4, "Legs")]
        items = draft(catalog=catalog, days=["legs"])["program"]["exercises"]
        self.assertEqual([i["exercise_id"] for i in items], [4])
        advanced = draft({**PROFILE, "fitness_level": "Advanced"}, catalog, days=["legs"])
        self.assertEqual({i["exercise_id"] for i in advanced["program"]["exercises"]}, {3, 4})

    def test_focus_adds_a_slot_for_that_muscle(self):
        groups = {e["exercise_id"]: e["muscle_group"] for e in CATALOG}
        plain = draft(days=["upper"])["program"]
        self.assertNotIn("Biceps", [groups[i["exercise_id"]] for i in plain["exercises"]])
        focused = build_draft(PROFILE, CATALOG, "auto", ["upper"], random.Random(0),
                              focus=["Biceps"])["program"]
        self.assertIn("Biceps", [groups[i["exercise_id"]] for i in focused["exercises"]])
        self.assertEqual(len(focused["exercises"]), 5)  # same length: last slot dropped
        self.assertEqual(focused["focus_area"], "Build muscle +Biceps")
        with self.assertRaises(GeneratorError):
            build_draft(PROFILE, CATALOG, focus=["Arms"])

    def test_stretch_closes_each_day_when_available(self):
        catalog = CATALOG + [exercise(20, "Legs", "Static", is_stretch=True, optimal_rep_max=1)]
        program = build_draft(PROFILE, catalog, "auto", ["legs"], random.Random(0),
                              stretch=True)["program"]
        last = program["exercises"][-1]
        self.assertEqual((last["exercise_id"], last["exercise_order"], last["rep_max"]),
                         (20, len(program["exercises"]), 1))
        no_mat = build_draft(PROFILE, CATALOG, "auto", ["legs"], random.Random(0), stretch=True)
        self.assertEqual(len(no_mat["program"]["exercises"]), len(program["exercises"]) - 1)
        ProgramCreate.model_validate(as_request_json(program))

    def test_records_set_the_starting_load(self):
        # 100 kg x 5 -> 1RM 116.7; 8 reps at RPE 9 (1 in reserve) -> 89.7 -> rounded down 89.5
        self.assertEqual(working_weight({"weight_kg": 100, "reps": 5}, 8, 9), 89.5)
        program = build_draft(PROFILE, CATALOG, "auto", ["legs"], random.Random(0),
                              records={2: {"weight_kg": 100, "reps": 5}})["program"]
        first = program["exercises"][0]
        # Beginner: 10 reps at RPE 8 (2 in reserve) -> 116.7 / (1 + 12/30) = 83.3 -> 83.0
        self.assertEqual((first["exercise_id"], first["target_weight"]), (2, 83.0))  # preferred
        self.assertTrue(all(i["target_weight"] is None for i in program["exercises"][1:]))
        ProgramCreate.model_validate(as_request_json(program))

    def test_first_session_load_matches_agreed_examples(self):
        man = {"weight_kg": 70, "height_cm": 175, "age": 25, "gender": "Male"}
        woman = {"weight_kg": 55, "height_cm": 160, "age": 25, "gender": "Female"}
        cases = [  # muscle, mechanics, equipment_id -> man, woman (beginner 10 reps at RPE 8)
            ("Legs", "Compound", 3, 32.5, 20.0),       # Barbell Squat
            ("Chest", "Compound", 3, 22.5, None),      # Barbell Bench: woman below the empty bar
            ("Chest", "Compound", 2, 9.0, 4.0),        # Dumbbell Bench, per hand
            ("Back", "Compound", 10, 22.5, 10.0),      # Lat Pulldown machine
            ("Biceps", "Isolation", 2, 4.0, 2.0),      # Dumbbell Curl
            ("Shoulders", "Isolation", 2, 2.0, 2.0),   # Lateral raise: lightest dumbbell
        ]
        for muscle, mechanics, equipment, for_man, for_woman in cases:
            move = exercise(1, muscle, mechanics, equipment_id=equipment)
            with self.subTest(muscle=muscle, equipment=equipment):
                self.assertEqual(starting_weight(man, move, 10, 8), for_man)
                self.assertEqual(starting_weight(woman, move, 10, 8), for_woman)

    def test_first_session_load_adjustments(self):
        squat = exercise(1, "Legs", equipment_id=3)
        man = {"weight_kg": 70, "height_cm": 175, "age": 25, "gender": "Male"}
        self.assertEqual(starting_weight({**man, "gender": None}, squat, 10, 8), 25.0)  # x0.75 legs
        self.assertEqual(starting_weight({**man, "age": 55}, squat, 10, 8), 25.0)       # x0.8
        self.assertAlmostEqual(effective_weight(110, 170), 81.6875)             # BMI-capped
        for missing in ({**man, "weight_kg": None}, None):
            self.assertIsNone(starting_weight(missing, squat, 10, 8))
        for move in (exercise(1, "Core", "Isolation", equipment_id=2),  # core: none
                     exercise(1, "Legs", equipment_id=1)):              # bodyweight: none
            self.assertIsNone(starting_weight(man, move, 10, 8))

    def test_first_session_load_only_for_levels_1_2_without_record(self):
        catalog = [exercise(1, "Legs", equipment_id=3), exercise(2, "Legs", equipment_id=3)]
        body = {"weight_kg": 70, "height_cm": 175, "age": 25, "gender": "Male"}
        beginner = build_draft(PROFILE, catalog, "auto", ["legs"], random.Random(0), body=body,
                               records={2: {"weight_kg": 100, "reps": 5}})["program"]["exercises"]
        self.assertEqual({i["exercise_id"]: i["target_weight"] for i in beginner}, {1: 32.5, 2: 83.0})
        advanced = build_draft({**PROFILE, "fitness_level": "Intermediate"}, catalog, "auto", ["legs"],
                               random.Random(0), body=body)["program"]["exercises"]
        self.assertTrue(all(i["target_weight"] is None for i in advanced))
        ProgramCreate.model_validate(as_request_json({"program_name": "x", "program_type": "x",
                                                      "focus_area": "x", "exercises": beginner}))

    def test_new_levels_and_goals(self):
        hard = [exercise(3, "Legs", sfr_category="Very High Fatigue"), exercise(4, "Legs")]
        novice = draft({**PROFILE, "fitness_level": "Novice"}, hard, days=["legs"])
        self.assertEqual([i["exercise_id"] for i in novice["program"]["exercises"]], [4])
        expert = draft({**PROFILE, "fitness_level": "Expert"}, hard, days=["legs"])
        self.assertEqual(len(expert["program"]["exercises"]), 2)
        for goal in ("Maintain weight", "Lose fat and build muscle"):
            ProgramCreate.model_validate(draft({**PROFILE, "primary_goal": goal})["program"])

    def test_focus_area_fits_varchar_50(self):
        long_goal = {**PROFILE, "primary_goal": "Lose fat and build muscle"}
        area = build_draft(long_goal, CATALOG, "auto", None, random.Random(0),
                           focus=["Shoulders", "Triceps", "Biceps"])["program"]["focus_area"]
        self.assertEqual(area, "Focus: Shoulders/Triceps/Biceps")
        self.assertLessEqual(len(area), 50)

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

    def test_onboarding_answers_are_accepted_and_checked(self):
        body = {"focus": ["Chest"], "stretch": True,
                "records": [{"exercise_id": 4, "weight_kg": 60, "reps": 8}]}
        with client_with_database(*self.results()) as (client, engine, conn):
            response = client.post("/programs/generate/preview", json=body)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["program"]["focus_area"], "Build muscle +Chest")
            self.assertEqual(conn.execute.call_count, 3)  # same three SELECTs, nothing new
            engine.begin.assert_not_called()
        for bad in ({"focus": ["Arms"]}, {"focus": ["Chest", "Back", "Legs", "Core"]},
                    {"records": [{"exercise_id": 4, "weight_kg": 60, "reps": 0}]}):
            with client_with_database(*self.results()) as (client, _, __):
                self.assertEqual(client.post("/programs/generate/preview", json=bad).status_code, 422)

    def test_body_comes_from_profile_row(self):
        row = {**PROFILE, "gender": "Male", "birth_date": date(2000, 12, 11),
               "height_cm": Decimal("175.0"), "weight_kg": Decimal("70.00")}
        self.assertEqual(body_of(row, today=date(2026, 12, 10)),
                         {"weight_kg": 70.0, "height_cm": 175.0, "age": 25, "gender": "Male"})
        self.assertEqual(body_of(PROFILE)["age"], None)  # no birth date, no weight
        with client_with_database(user_result(), profile_result(row),
                                  rows_result([exercise(1, "Legs", equipment_id=3)])) as (client, _, conn):
            response = client.post("/programs/generate/preview", json={"days": ["legs"]})
            self.assertEqual(response.json()["program"]["exercises"][0]["target_weight"], 32.5)
            self.assertEqual(conn.execute.call_count, 3)  # weight comes in the profile SELECT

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
