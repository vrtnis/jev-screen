"""Extract individual glyphs and an isolated reference. No template comparisons."""

from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
DEFAULT_IMAGE = HERE / "puzzle.png"
# Half-open boxes identify the puzzle and the reference in the supplied X post.
BOARD = (18, 545, 1146, 1179)
AVATAR = (17, 36, 93, 112)
SIDE = 25


@dataclass
class Library:
    xy: np.ndarray
    cells: np.ndarray
    reference: np.ndarray


def normalize(region):
    """Keep aspect ratio. The padding removes other glyphs from the comparison."""
    h, w = region.shape
    step = max(h, w) / 21
    v, u = (np.indices((SIDE, SIDE)) - (SIDE - 1) / 2) * step
    a = ndi.map_coordinates(region, [v + (h - 1) / 2, u + (w - 1) / 2], order=1)
    return np.clip(a / max(np.percentile(a, 98), 0.001), 0, 1).astype("f")


def load(image=DEFAULT_IMAGE, box=BOARD, avatar=AVATAR, *, blind=True):
    """In blind mode extract a reference for Jev but never describe or compare it."""
    rgb = np.asarray(Image.open(image).convert("RGB"), dtype="f")
    for x0, y0, x1, y1 in (box, avatar):
        if not (0 <= x0 < x1 <= rgb.shape[1] and 0 <= y0 < y1 <= rgb.shape[0]):
            raise ValueError("Check crop coordinates against screenshot dimensions.")
    x0, y0, x1, y1 = avatar
    ref = np.clip((225 - rgb[y0:y1, x0:x1, 0]) / 195, 0, 1)
    ry, rx = np.where(ref > 0.48)
    if not len(ry):
        raise ValueError("No dark reference strokes in avatar.")
    ref = ref[ry.min() : ry.max() + 1, rx.min() : rx.max() + 1]
    if not blind:
        raise ValueError("Only blind screening is supported")
    ref = np.pad(ref, max(1, round(0.06 * max(ref.shape))))
    x0, y0, x1, y1 = box
    light = rgb[y0:y1, x0:x1] @ np.array([0.299, 0.587, 0.114], dtype="f")
    lab, _ = ndi.label(light > 22, structure=np.ones((3, 3)))
    cells, centers = [], []
    for label, (ys, xs) in enumerate(ndi.find_objects(lab), 1):
        w, h = xs.stop - xs.start, ys.stop - ys.start
        interior = lab[ys, xs] == label
        if max(w, h) < 12 or interior.sum() < 32:
            continue
        value = np.where(interior, light[ys, xs] - 12, 0)
        cells.append(normalize(value))
        centers.append([x0 + (xs.stop + xs.start - 1) // 2, y0 + (ys.stop + ys.start - 1) // 2])
    if len(cells) < 32:
        raise ValueError(
            "Too few symbols. Expected the original pink-on-black board at native scale."
        )
    cells = np.array(cells)
    return Library(np.array(centers), cells, ref.astype("f"))
