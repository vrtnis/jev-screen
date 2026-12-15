"""Evaluation only. Fixture coordinates never enter the online policy."""

from pathlib import Path
import argparse
import io
import json

from PIL import Image
import numpy as np

from screen import DEFAULT_IMAGE, JevOracle, key, load, finish, report, run

EXPECTED = (818, 959)
DESTINATION = (374, 803)
CASES = ("original", "moved", "absent", "halfturn", "quarterturn")


def board_case(name):
    if name == "original":
        return load(blind=True)
    if name not in CASES:
        raise ValueError("Unknown board")

    def window(x, y):
        return np.s_[y - 11 : y + 12, x - 11 : x + 12]

    with Image.open(DEFAULT_IMAGE) as src:
        pixels = np.array(src.convert("RGB"))
    a, b = window(*EXPECTED), window(*DESTINATION)
    if name == "moved":
        pixels[a], pixels[b] = pixels[b].copy(), pixels[a].copy()
    elif name == "absent":
        pixels[a] = pixels[b].copy()
    else:
        pixels[a] = np.rot90(pixels[a], 2 if name == "halfturn" else 1).copy()
    with io.BytesIO() as stream:
        Image.fromarray(pixels).save(stream, format="BMP")
        stream.seek(0)
        return load(stream, blind=True)


def repeat(cases, out):
    out.mkdir(exist_ok=True, parents=True)
    secret = key()
    for name in cases:
        b = board_case(name)
        t = finish(run(b.cells, JevOracle(b.reference, secret)), b)
        print(name, end=" ")
        report(t)
        (out / (name + ".json")).write_text(json.dumps(t, indent=2), encoding="utf-8")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--live", action="store_true", required=True)
    ap.add_argument("--out", type=Path, default=Path("new_runs"))
    args = ap.parse_args()
    repeat(CASES, args.out)
