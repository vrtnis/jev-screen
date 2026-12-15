"""A fixed set of shape questions, shared across target symbols."""

import numpy as np
from scipy import ndimage as ndi

TRAITS = {
    "portrait": "Is the symbol itself substantially taller than it is wide (at least 20% taller)? Ignore the image margins.",
    "landscape": "Is the symbol itself substantially wider than it is tall (at least 20% wider)? Ignore the image margins.",
    "one": "Is there at least one fully enclosed dark space INSIDE the white strokes, like a hole in the letter O?",
    "two": "Are there at least two separate enclosed dark windows bounded by white strokes? Count only closed interior spaces.",
    "four": "Are there four or more separate dark regions fully enclosed by the white lines? Count each little enclosed face separately.",
    "connected": "Are the white strokes joined into a single connected object, with no detached pieces?",
    "vertical": "If mirrored left to right with no rotation, would the white design still look the same? Include the internal lines.",
    "horizontal": "If flipped from top to bottom with no rotation, would the white design still look the same? Include the internal lines.",
    "halfturn": "Does the design have 180 degree rotation symmetry? Would it look unchanged upside down? Include interior detail.",
    "center": "Is the very center of the design mostly filled by white foreground rather than dark background?",
    "filled": "Does white ink cover more than two thirds of the tight rectangular bounding box of this symbol?",
    "round": "Is the outer silhouette approximately a full circle, like a disk or ring? Ignore internal marks.",
}


def describe(mask):
    """Estimate soft truth values from each board mask. No target is accepted."""
    out = []
    for level in (0.25, 0.40, 0.55):
        m = mask >= level
        rows, cols = np.where(m)
        if len(rows) == 0:
            continue
        m = m[rows.min() : rows.max() + 1, cols.min() : cols.max() + 1]
        h, w = m.shape
        holes = ndi.binary_fill_holes(m) & ~m
        labs, _ = ndi.label(holes)
        count = int((np.bincount(labs.ravel())[1:] >= 3).sum())
        labs, _ = ndi.label(m, np.ones((3, 3)))
        connected = (np.bincount(labs.ravel())[1:] >= 4).sum() == 1

        def symmetry(other):
            # Soft Dice overlap, ignoring empty background.
            return (np.count_nonzero(m & other) / m.sum() - 0.48) / 0.4

        y, x = np.indices(m.shape)
        r = np.hypot(y - (h - 1) / 2, x - (w - 1) / 2)
        center = m[r <= max(h, w) * 0.11].mean()
        disk = r <= max(h, w) * 0.5
        silhouette = m | holes
        circle = (silhouette & disk).sum() / (silhouette | disk).sum()
        out.append(
            [
                (h / w - 1.10) / 0.20,
                (w / h - 1.10) / 0.20,
                count >= 1,
                count >= 2,
                count >= 4,
                connected,
                symmetry(m[:, ::-1]),
                symmetry(m[::-1, :]),
                symmetry(m[::-1, ::-1]),
                center,
                (m.mean() - 0.55) / 0.22,
                (circle - 0.65) / 0.23,
            ]
        )
    if not out:
        raise ValueError("Empty symbol mask")
    return np.clip(out, 0, 1).mean(0)


def rank(index, query):
    """Min/max Tanimoto between a binary query and soft candidate fingerprints.

    A quarter turn swaps the two aspect and two reflection tests. Half turns
    preserve every trait. No target pixels, candidate IDs or coordinates enter.
    """
    x = np.asarray(index)
    p = np.asarray(query, dtype=float)
    if p.shape != (len(TRAITS),) or not np.isfinite(p).all() or np.any((p < 0) | (p > 1)):
        raise ValueError("Invalid Jev fingerprint")
    if x.ndim != 2 or x.shape[1] != len(p) or not np.isfinite(x).all():
        raise ValueError("Invalid candidate descriptors")
    quarter = x[:, [1, 0, 2, 3, 4, 5, 7, 6, 8, 9, 10, 11]]
    return np.maximum(tanimoto(x, p), tanimoto(quarter, p))


def tanimoto(index, query):
    """Min/max Tanimoto shared by the image and solubility experiments."""
    bits = (np.asarray(query) >= 0.5).astype(float)
    union = np.maximum(index, bits).sum(1)
    return np.minimum(index, bits).sum(1) / np.maximum(union, 1e-9)


def ask(judge):
    questions = {
        name: {"type": "noul", "instructions": "Inspect only the white mark in `reference`. " + q}
        for name, q in TRAITS.items()
    }
    answers = judge._ask({}, questions)
    return [float(answers[k]["noul"]) for k in TRAITS]
