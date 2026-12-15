"""Offline unit and integration tests. No API key is read."""

import unittest
from unittest.mock import patch

from replay import read, replay, Recorded
from screen import challenge, run, load
from fingerprint import rank, tanimoto
import numpy as np


class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.trace = read("runs/original.json")
        cls.b = load(blind=True)

    def test_saved_decisions(self):
        cases = replay()
        self.assertEqual(cases["original"]["xy"], [818, 959])
        self.assertEqual(cases["moved"]["xy"], [374, 803])
        self.assertIsNone(cases["absent"]["xy"])
        for case in ("quarterturn", "halfturn"):
            self.assertEqual(cases[case]["reason"], "confirmed")

    def test_selective_response_is_required(self):
        # A model that picks any distractor in the negative control must fail.
        mock = dict(self.trace, withdrawal=self.trace["decoys"][0])
        result = run(self.b.cells, Recorded(mock))
        self.assertIsNone(result["winner"])
        self.assertEqual(result["reason"], "decoy_accepted")

    def test_rejection_has_priority(self):
        mock = dict(self.trace, choice=None)
        self.assertIsNone(run(self.b.cells, Recorded(mock))["winner"])

    def test_new_lead_changes_the_challenge(self):
        altered = self.trace["primary"][1]
        panel = challenge(self.b.cells, altered)
        self.assertNotEqual(panel, self.trace["decoys"])
        self.assertNotIn(altered, panel)
        with (
            patch.object(
                Recorded,
                "score",
                return_value={i: float(i == altered) for i in self.trace["primary"]},
            ),
            patch.object(Recorded, "confirm", return_value=None),
        ):
            result = run(self.b.cells, Recorded(self.trace))
        self.assertEqual(result["lead"], altered)
        self.assertEqual(result["decoys"], panel)

    def test_tanimoto(self):
        sim = tanimoto(np.array([[1, 0, 1], [1, 1, 0], [0, 1, 0]]), [1, 0, 1])
        np.testing.assert_allclose(sim, [1, 1 / 3, 0])
        with self.assertRaises(ValueError):
            rank(np.ones((8, 12)), np.full(12, np.nan))

    def test_calls(self):
        self.assertEqual(self.trace["calls"], 4)
        self.assertEqual(self.trace["questions"], 18)
        self.assertEqual(self.trace["inspected"], 7)


if __name__ == "__main__":
    unittest.main()
