"""Verify the five recorded Jev runs without calling the API."""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
import argparse
import json
from pathlib import Path

import numpy as np

from fixtures import board_case, EXPECTED, DESTINATION, CASES
from screen import run, finish, content_id, primary

HERE = Path(__file__).resolve().parent


def read(name):
    return json.loads((HERE / name).read_bytes())


class Recorded:
    """Answers are available only for the exact questions and masks in a trace."""

    def __init__(self, trace):
        self.trace = trace
        self.calls = 0

    def _ask(self, assets, questions):
        assert self.calls == 0 and not assets and list(questions) == self.trace["traits"]
        self.calls += 1
        return {
            key: {"type": "noul", "noul": value}
            for key, value in zip(questions, self.trace["query"])
        }

    def verify(self, candidates, ids):
        assert list(candidates) == ids
        for i, mask in candidates.items():
            assert content_id(mask) == self.trace["mask_ids"][str(i)]

    def score(self, candidates):
        assert self.calls == 1
        self.verify(candidates, self.trace["primary"])
        self.calls += 1
        return dict(zip(candidates, self.trace["scores"]))

    def confirm(self, candidates, reverse=False):
        assert self.calls == 2 + int(reverse)
        ids = [] if reverse else [self.trace["lead"]]
        self.verify(candidates, ids + self.trace["decoys"])
        self.calls += 1
        return self.trace["withdrawal" if reverse else "choice"]


def replay():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    results = {}
    for case in CASES:
        b = board_case(case)
        t = read("runs/" + case + ".json")
        expected = DESTINATION if case == "moved" else EXPECTED
        actual = finish(run(b.cells, Recorded(t)), b)
        assert np.allclose(t["similarities"], actual["similarities"])
        actual["similarities"] = t["similarities"]
        assert actual == t
        if case == "absent":
            assert t["winner"] is None and t["choice"] is None
        else:
            assert t["winner"] == t["primary"][0]
            assert np.max(np.abs(np.array(t["xy"]) - expected)) <= 1
        assert t["withdrawal"] is None
        # Reordering the library does not alter which four masks rank highest.
        rng = np.random.default_rng(123)
        perm = rng.permutation(len(b.cells))
        ids, _ = primary(b.cells[perm], t["query"])
        assert [content_id(b.cells[perm[i]]) for i in ids] == [
            content_id(b.cells[i]) for i in t["primary"]
        ]
        results[case] = {
            k: t[k] for k in ["count", "xy", "reason", "calls", "questions", "inspected"]
        }
    return results


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()
    result = replay()
    s = json.dumps(result, indent=2)
    if args.out:
        args.out.write_text(s, encoding="utf-8")
    print(s)
