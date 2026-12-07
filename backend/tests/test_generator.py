"""Pure generator rules: no database or HTTP needed."""

import unittest

from backend.generator import GeneratorError, choose_days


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


if __name__ == "__main__":
    unittest.main()
