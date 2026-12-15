"""Reconstruct the four Jev panels from recorded answers and PNG hashes."""

import hashlib

import screen
import replay
import board
import jev
import numpy as np
from PIL import Image

NAMES = {
    "portrait": "20% taller",
    "landscape": "20% wider",
    "one": "1+ apertures",
    "two": "2+ apertures",
    "four": "4+ apertures",
    "connected": "One piece",
    "vertical": "Left–right symmetry",
    "horizontal": "Top–bottom symmetry",
    "halfturn": "180° symmetry",
    "center": "Solid center",
    "filled": "Over ⅔ filled",
    "round": "Round outline",
}


def data_url(mask):
    return "data:image/png;base64," + jev._asset(mask)["data_base64"]


class PanelReplay:
    """Recover option order from the exact assets, including the reversed panel."""

    score = jev.JevOracle.score
    confirm = jev.JevOracle.confirm

    def __init__(self, trace, masks):
        self.t = trace
        self.lookup = {url.split(",", 1)[1]: i for i, url in masks.items()}
        assert len(self.lookup) == trace["inspected"]
        self.calls = 0
        self.panels = []

    def _ask(self, assets, questions):
        t = self.t
        kind = ("query", "score", "choice", "withdrawal")[self.calls]
        images = {ref: self.lookup[a["data_base64"]] for ref, a in assets.items()}
        ids = list(images.values())
        labels = list(questions)
        selected = None
        if kind == "query":
            assert not ids and labels == t["traits"]
            values = t["query"]
        elif kind == "score":
            assert ids == t["primary"]
            values = t["scores"]
            selected = ids[values.index(max(values))]
        else:
            criteria = questions["final"]["criteria"]
            labels = list(criteria)
            assert labels[-1] == "none"
            assert ids == [images[criteria[k]] for k in labels[:-1]]
            selected = t[kind]
            values = ["none" if selected is None else labels[ids.index(selected)]]

        items, answers = [], {}
        for (key, q), value in zip(questions.items(), values, strict=True):
            # Original transient upload UUIDs were not logged. Use board IDs.
            text = q["instructions"]
            for ref, i in images.items():
                text = text.replace(ref, f"[{i}]")
            items.append(dict(key=key, type=q["type"], text=text, answer=value))
            answers[key] = {"type": q["type"], q["type"]: value}
        self.panels.append(dict(kind=kind, ids=ids, questions=items, labels=labels, selected=selected))
        self.calls += 1
        return answers


def lead_bounds(image, xy, digest):
    """Return the tight stroke bounds and the 23 px square used in fixtures.py."""
    x, y = xy
    crop = [x - 11, y - 11, x + 12, y + 12]
    rgb = np.asarray(image.crop(crop).convert("RGB"), dtype="f")
    light = rgb @ np.array([0.299, 0.587, 0.114], dtype="f")
    rows, cols = np.where(light > 22)
    l, r = int(cols.min()), int(cols.max()) + 1
    u, d = int(rows.min()), int(rows.max()) + 1
    mask = board.normalize(np.where(light > 22, light - 12, 0)[u:d, l:r])
    assert screen.content_id(mask) == digest
    return [crop[0] + l, crop[1] + u, crop[0] + r, crop[1] + d], crop


def export():
    if not __debug__:
        raise RuntimeError("Enable assertions to verify the recording.")
    trace_path = board.HERE / "runs" / "original.json"
    t = replay.read("runs/original.json")
    b = board.load()
    assert screen.finish(screen.run(b.cells, replay.Recorded(t)), b) == t
    assert list(NAMES) == t["traits"]

    index = screen.index_of(b.cells)
    scores = screen.rank(index, t["query"])
    order = screen.sorted_ids(scores, b.cells)
    assert order[:4] == t["primary"]
    ranks = np.argsort(order) + 1
    candidates = [
        dict(id=i, x=x, y=y, score=float(scores[i]), rank=int(ranks[i]))
        for i, (x, y) in enumerate(b.xy.tolist())
    ]
    masks = {int(i): data_url(b.cells[int(i)]) for i in t["mask_ids"]}
    judge = PanelReplay(t, masks)
    assert screen.finish(screen.run(b.cells, judge), b) == t
    assert sum(len(p["questions"]) for p in judge.panels) == t["questions"]
    assert judge.panels[3]["ids"] == [
        i for i in reversed(judge.panels[2]["ids"]) if i != t["lead"]
    ]
    with Image.open(board.DEFAULT_IMAGE) as image:
        size = image.size
        lead_box, lead_crop = lead_bounds(image, b.xy[t["lead"]].tolist(), t["mask_ids"][str(t["lead"])])
    data = dict(
        t,
        mode="replay",
        size=size,
        board=board.BOARD,
        avatar=board.AVATAR,
        leadBox=lead_box,
        leadCrop=lead_crop,
        candidates=candidates,
        names=list(NAMES.values()),
        bits=[int(v >= 0.5) for v in t["query"]],
        reference=data_url(b.reference),
        referenceId=screen.content_id(b.reference),
        masks=masks,
        fingerprint={i: index[i].tolist() for i in masks},
        panels=judge.panels,
        provenance={
            "screenshotSha256": hashlib.sha256(board.DEFAULT_IMAGE.read_bytes()).hexdigest(),
            "traceSha256": hashlib.sha256(trace_path.read_bytes()).hexdigest(),
            "note": "Panel labels reconstructed from PNG hashes. Bracketed IDs replace temporary asset UUIDs.",
        },
    )
    return data, b, index
