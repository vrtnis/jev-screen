"""Build a standalone, silent replay from the recorded responses."""

import base64
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from export_demo import export
from screen import content_id
import numpy as np


def b64(data):
    return base64.b64encode(data).decode("ascii")


def lab_data(cells, index):
    # Quantize masks to four bits per pixel for the optional ranking experiment.
    raw = np.rint(cells * 15).astype("uint8").reshape(-1)
    ink = raw[::2].copy()
    ink[: len(raw) // 2] |= raw[1::2] << 4
    order = sorted(range(len(cells)), key=lambda i: content_id(cells[i]))
    return dict(fp=b64(index.astype("<f8").tobytes()), ink=b64(ink.tobytes()), order=order)


def build():
    data, board, index = export()
    record = json.dumps(data, separators=(",", ":"), allow_nan=False)
    photo = "data:image/png;base64," + b64((HERE.parent / "puzzle.png").read_bytes())
    lab = lab_data(board.cells, index)
    script = "\n".join([
        "const shotUrl=" + json.dumps(photo) + ";",
        "const D=" + record + ";",
        (HERE / "film.js").read_text(encoding="utf-8"),
        "const lab=" + json.dumps(lab) + ";",
        (HERE / "lab.js").read_text(encoding="utf-8"),
    ])
    if "</script" in script.lower():
        raise ValueError("Invalid script content")
    shell = (HERE / "player.html").read_text(encoding="utf-8")
    return shell.replace("/* FILM */", script)


if __name__ == "__main__":
    page = HERE / "index.html"
    page.write_bytes(build().encode("utf-8"))
    print(f"Wrote {page}")
