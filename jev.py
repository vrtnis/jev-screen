"""Live Jev client for the TypeSafe logo puzzle. No network activity at import time.

Only the normalized reference and individual candidate masks leave the machine.
See https://docs.typesafe.ai/images for the experimental image/asset contract.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import time
import uuid
from http.client import HTTPException
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

import numpy as np
from PIL import Image, ImageOps

ENDPOINT = "https://api.typesafe.ai/v1/systemone"
MODEL = "jev-1.14.0"
BATCH = 16
RULE = (
    "Compare the outer contour, inner paths, gaps and how the lines connect. "
    "Allow rotation, scale and slight blur. Reject different connections, "
    "mirror images and shapes that share only the silhouette."
)


class JevError(RuntimeError):
    """A live run cannot continue. Never substitute a local prediction."""


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        # Never forward credentials or images to a redirected destination.
        return None


def _asset(mask: np.ndarray) -> dict:
    """Convert a bright-on-dark mask into a PNG above Jev's 280 px minimum."""
    data = np.asarray(mask, dtype=np.float32)
    if data.ndim != 2 or not data.size or not np.isfinite(data).all():
        raise ValueError("Expected a finite 2D mask.")
    image = Image.fromarray(np.rint(255 * np.clip(data, 0, 1)).astype(np.uint8))
    image = ImageOps.pad(image, (336, 336), method=Image.Resampling.BICUBIC, color=0)
    buf = io.BytesIO()
    image.convert("RGB").save(buf, format="PNG")
    return {
        "type": "image",
        "format": "png",
        "data_base64": base64.b64encode(buf.getvalue()).decode("ascii"),
    }


class JevOracle:
    """Score candidates with Noul and adjudicate finalists with Choice.

    calls counts attempted HTTP requests including retries. References are fresh
    UUIDs because the server substitutes every occurrence inside string values.
    """

    def __init__(self, reference: np.ndarray, api_key=None):
        key = api_key if api_key is not None else os.environ.get("TYPESAFE_API_KEY", "")
        key = key.strip()
        if not key or not all(33 <= ord(c) <= 126 for c in key):
            raise JevError("Set a valid TYPESAFE_API_KEY to run the live Jev judge.")
        self._key = key
        self._reference = _asset(reference)
        self._http = build_opener(_NoRedirect())
        self.calls = 0

    def _ask(self, assets: dict, questions: dict) -> dict:
        ref = str(uuid.uuid4())
        body = {
            "model": MODEL,
            "state": {"reference": ref},
            "assets": {ref: self._reference, **assets},
            "questions": questions,
        }
        request = Request(
            ENDPOINT,
            data=json.dumps(body).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self._key}",
                "Content-Type": "application/json",
                "TypeSafe-Danger-Zone-Images": "true",
            },
        )
        for attempt in range(2):
            self.calls += 1
            try:
                with self._http.open(request, timeout=25) as response:
                    answers = json.load(response)["answers"]
                if not isinstance(answers, dict) or set(answers) != set(questions):
                    raise JevError("Jev returned an incomplete answer set.")
                for name, item in answers.items():
                    if not isinstance(item, dict) or item.get("type") != questions[name]["type"]:
                        raise JevError("Jev returned an unexpected answer type.")
                return answers
            except HTTPError as exc:
                exc.close()
                if not attempt and exc.code in (429, 502, 503, 504):
                    try:
                        delay = float((exc.headers or {}).get("Retry-After", "1"))
                    except ValueError:
                        delay = 4  # Unknown delay. Stop rather than retry too early.
                    if 0 <= delay <= 3:
                        time.sleep(delay)
                        continue
                hint = {
                    401: "Check TYPESAFE_API_KEY.",
                    403: "Check account permissions.",
                    429: "Wait for the rate limit to reset.",
                }.get(exc.code, "")
                raise JevError(f"Jev request failed (HTTP {exc.code}). {hint}".strip()) from None
            except (URLError, OSError, HTTPException):
                # A timed-out POST may already have been billed.
                raise JevError("Jev connection failed or timed out.") from None
            except (ValueError, KeyError, TypeError):
                raise JevError("Jev returned an invalid response.") from None

    def score(self, candidates: dict[int, np.ndarray]) -> dict[int, float]:
        """Return each crop's Noul yes probability, one isolated question per crop."""
        items = list(candidates.items())
        results = {}
        for start in range(0, len(items), BATCH):
            assets, questions, lookup = {}, {}, {}
            for index, (cell, mask) in enumerate(items[start : start + BATCH]):
                ref, name = str(uuid.uuid4()), f"q{index}"
                assets[ref] = _asset(mask)
                lookup[name] = cell
                questions[name] = {
                    "type": "noul",
                    "instructions": f"Is this symbol {ref} the same logo as `reference`? {RULE}",
                }
            for name, answer in self._ask(assets, questions).items():
                p = answer.get("noul")
                if type(p) not in (float, int) or not 0 <= p <= 1:
                    raise JevError("Jev returned an invalid Noul probability.")
                results[lookup[name]] = float(p)
        return results

    def confirm(self, candidates: dict[int, np.ndarray], *, reverse=False) -> int | None:
        """Compare one to four finalists, allowing Jev to reject all of them."""
        if not candidates:
            return None
        if len(candidates) > 4:
            raise ValueError("Supply at most four finalists.")
        # The option order depends on image content, never the prior rank or coordinates.
        entries = [(cell, _asset(mask)) for cell, mask in candidates.items()]
        entries.sort(
            key=lambda pair: hashlib.sha256(pair[1]["data_base64"].encode()).digest(),
            reverse=reverse,
        )
        assets, criteria, lookup = {}, {}, {}
        for label, (cell, asset) in zip("ABCD", entries):
            ref = str(uuid.uuid4())
            assets[ref] = asset
            criteria[label] = ref
            lookup[label] = cell
        criteria["none"] = "None of these symbols matches the reference logo."
        question = {
            "type": "choice",
            "criteria": criteria,
            "instructions": f"Which image matches `reference` exactly? {RULE} "
            "Choose none if no image qualifies.",
        }
        choice = self._ask(assets, {"final": question})["final"].get("choice")
        if not isinstance(choice, str) or choice not in criteria:
            raise JevError("Jev returned an invalid finalist choice.")
        return lookup.get(choice)
