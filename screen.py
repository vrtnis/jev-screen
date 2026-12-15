"""Fingerprint search and a lead-withdrawal control for the TypeSafe logo puzzle."""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
import argparse
from functools import lru_cache
import getpass
import hashlib
import json
from pathlib import Path
import warnings

import numpy as np

from board import AVATAR, BOARD, DEFAULT_IMAGE, load
from fingerprint import ask, rank, describe, TRAITS
from jev import JevOracle, JevError, MODEL

PANEL = 4


@lru_cache(maxsize=10000)
def describe_once(data):
    return describe(np.frombuffer(data, dtype=np.float32).reshape((25, 25)))


def index_of(cells):
    return np.stack([describe_once(m.astype(np.float32).tobytes()) for m in cells])


def content_id(mask):
    return hashlib.sha256(mask.astype(np.float32).tobytes()).hexdigest()


def sorted_ids(scores, cells):
    return sorted(range(len(scores)), key=lambda i: (-float(scores[i]), content_id(cells[i])))


def primary(cells, query):
    scores = rank(index_of(cells), query)
    ids = sorted_ids(scores, cells)[:PANEL]
    return ids, [float(scores[i]) for i in ids]


def challenge(cells, lead):
    """The anchor is selected by Jev. Compare board crops only to that anchor."""

    def vector(masks):
        u = masks.reshape(len(masks), -1)
        u = u - u.mean(1, keepdims=True)
        return u / np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-6)

    v = vector(cells)
    anchors = vector(np.stack([np.rot90(cells[lead], k) for k in range(4)]))
    proximity = (v @ anchors.T).max(1)
    proximity[lead] = -np.inf
    return sorted_ids(proximity, cells)[:3]


def run(cells, judge):
    """A structural query, four single-item scores, a positive and a negative panel."""
    if len(cells) < PANEL:
        raise ValueError("At least four symbols required")
    query = ask(judge)
    ids, similarity = primary(cells, query)
    trace = dict(
        model=MODEL,
        count=len(cells),
        query=query,
        traits=list(TRAITS),
        primary=ids,
        similarities=similarity,
        winner=None,
        inspected=len(ids),
        mask_ids={str(i): content_id(cells[i]) for i in ids},
    )
    values = judge.score({i: cells[i] for i in ids})
    lead = max(ids, key=values.get)
    trace.update(
        scores=[values[i] for i in ids],
        lead=lead,
        calls=judge.calls,
        questions=len(query) + len(ids),
    )
    decoys = challenge(cells, lead)
    trace["mask_ids"].update({str(i): content_id(cells[i]) for i in decoys})
    selected = judge.confirm({i: cells[i] for i in [lead] + decoys})
    withdrawn = judge.confirm({i: cells[i] for i in decoys}, reverse=True)
    trace.update(
        decoys=decoys,
        choice=selected,
        withdrawal=withdrawn,
        calls=judge.calls,
        inspected=len(set(ids + decoys)),
        questions=trace["questions"] + 2,
    )
    if selected != lead:
        trace["reason"] = "lead_rejected"
    elif withdrawn is not None:
        trace["reason"] = "decoy_accepted"
    else:
        trace.update(winner=lead, reason="confirmed")
    return trace


def finish(trace, b):
    """The board has coordinates. The selector never received them."""
    w = trace["winner"]
    trace.update(xy=None if w is None else b.xy[w].tolist(), mode="live")
    return trace


def report(trace):
    keys = (
        "primary",
        "scores",
        "lead",
        "decoys",
        "choice",
        "withdrawal",
        "xy",
        "reason",
        "inspected",
        "questions",
        "calls",
    )
    print({k: trace[k] for k in keys if k in trace}, flush=True)


def key():
    if os.environ.get("TYPESAFE_API_KEY"):
        return os.environ["TYPESAFE_API_KEY"]
    warnings.simplefilter("error", getpass.GetPassWarning)
    return getpass.getpass("Temporary TypeSafe token (hidden): ")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--live", action="store_true", required=True)
    ap.add_argument("--image", type=Path, default=DEFAULT_IMAGE)
    ap.add_argument("--board", type=int, nargs=4, default=BOARD)
    ap.add_argument("--avatar", type=int, nargs=4, default=AVATAR)
    ap.add_argument("--out", type=Path, default=Path("repeat.json"))
    args = ap.parse_args()
    if args.out.suffix.lower() != ".json":
        ap.error("Use a JSON output filename")
    b = load(args.image, args.board, args.avatar, blind=True)
    try:
        t = finish(run(b.cells, JevOracle(b.reference, key())), b)
    except JevError as exc:
        ap.error(str(exc))
    report(t)
    args.out.write_text(json.dumps(t, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
