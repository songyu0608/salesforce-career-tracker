"""Business examples for the local model only."""

import unittest
from copy import deepcopy

from routing import load_cases, route


class RouteTests(unittest.TestCase):
    def setUp(self):
        cases = load_cases()
        self.caps = cases["caps"]
        self.rows = cases["requests"]

    def test_workbook_in_order(self):
        self.assertEqual({"N": 100, "S": 150, "W": None}, self.caps)
        self.assertEqual([f"R{i:02}" for i in range(1, 10)],
                         [row["key"] for row in self.rows])
        self.assertEqual(
            ["CENTRAL", "LOCAL", "LOCAL", "CENTRAL", "HOLD",
             "HOLD", "HOLD", "LOCAL", "LOCAL"],
            route(self.rows, self.caps),
        )

    def test_equal_and_one_above_each_cap(self):
        for region, cap in [("N", 100), ("S", 150)]:
            with self.subTest(region=region):
                rows = [{"region": region, "amount": n}
                        for n in (cap - 1, cap, cap + 1)]
                self.assertEqual(["LOCAL", "LOCAL", "CENTRAL"],
                                 route(rows, self.caps))

    def test_unknown_region_or_unusable_cap(self):
        rows = [{"region": key, "amount": 1}
                for key in ("X", None, "W", "Z", "Y")]
        caps = {"W": None, "Z": 0, "Y": -1}
        self.assertEqual(["HOLD"] * 5, route(rows, caps))

    def test_missing_and_nonpositive_amount(self):
        rows = [{"region": "N", "amount": n} for n in (None, 0, -1)]
        self.assertEqual(["HOLD"] * 3, route(rows, self.caps))

    def test_empty_batch(self):
        self.assertEqual([], route([], self.caps))

    def test_change_north_only_for_new_preview(self):
        before = route(self.rows, self.caps)
        after = route(self.rows, dict(self.caps, N=120))
        changes = [(row["key"], old, new)
                   for row, old, new in zip(self.rows, before, after) if old != new]
        self.assertEqual([("R01", "CENTRAL", "LOCAL")], changes)
        self.assertEqual(100, self.caps["N"])

    def test_repeat_and_reverse_preserve_inputs_and_positions(self):
        original = deepcopy((self.rows, self.caps))
        expected = route(self.rows, self.caps)
        self.assertEqual(expected, route(self.rows, self.caps))
        self.assertEqual(expected[::-1], route(self.rows[::-1], self.caps))
        self.assertEqual(original, (self.rows, self.caps))

    def test_200_requests_keep_all_positions_including_holds(self):
        pairs = [("N", 100), ("N", 101), ("W", 15), ("S", 101)]
        rows = [{"key": f"B{i:03}", "region": region, "amount": amount}
                for i, (region, amount) in enumerate(pairs * 50)]
        self.assertEqual(["LOCAL", "CENTRAL", "HOLD", "LOCAL"] * 50,
                         route(rows, self.caps))


if __name__ == "__main__":
    unittest.main()
