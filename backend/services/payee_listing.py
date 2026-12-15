"""One ordered, filtered page of the payee registry, with the A–Z index of the whole match.

A client showing hundreds of payees asks for the rows on screen and jumps by letter: ``letters``
says where each letter starts and how many names it holds, so nobody downloads the whole list
just to sort it or to draw an index.
"""

from __future__ import annotations

import unicodedata

from backend.core.errors import ValidationError
from backend.services import payee_registry

SORTS = ("name", "used")
MAX_PAGE = 500
OTHER = "#"
# Letters NFKD cannot take apart: "Đ" would otherwise get its own place after "Z".
_STROKED = str.maketrans({"đ": "d", "ø": "o", "ł": "l", "ħ": "h", "ŧ": "t", "æ": "ae", "œ": "oe"})


def fold(text: str) -> str:
    """``text`` without case or accents, for ordering and matching."""
    plain = unicodedata.normalize("NFKD", (text or "").strip().casefold())
    return "".join(c for c in plain if unicodedata.category(c) != "Mn").translate(_STROKED)


def letter_of(name: str) -> str:
    first = fold(name)[:1]
    return first.upper() if first.isalpha() else OTHER


def _name_key(row: dict) -> tuple:
    letter = letter_of(row["name"])
    return (letter == OTHER, letter, fold(row["name"]), row["name"], row["id"])


def _matches(row: dict, word: str) -> bool:
    return word in fold(row["name"]) or any(word in fold(a) for a in row["aliases"])


def _letters(rows: list[dict]) -> list[dict]:
    """Where each letter starts in name-ordered ``rows`` and how many names it holds."""
    out: list[dict] = []
    for offset, row in enumerate(rows):
        letter = letter_of(row["name"])
        if not out or out[-1]["letter"] != letter:
            out.append({"letter": letter, "offset": offset, "count": 0})
        out[-1]["count"] += 1
    return out


def page(
    *,
    sort: str = "name",
    q: str = "",
    hidden: bool | None = None,
    uncategorized: bool = False,
    offset: int = 0,
    limit: int = 100,
) -> dict:
    """``{payees, count, total, has_more, letters}``: ``count`` rows of the ``total`` that match.

    ``sort`` is ``name`` (A–Z without case or accents, names that start with no letter last) or
    ``used`` (most payments first); ``letters`` is filled for ``name`` only. ``uncategorized``
    keeps payees with no default spending category."""
    if sort not in SORTS:
        raise ValidationError(f"sort must be one of: {', '.join(SORTS)}")
    word = fold(q)
    rows = [
        r
        for r in payee_registry.list_registry(with_usage=True)
        if (hidden is None or r["hidden"] == hidden)
        and (not uncategorized or not r["default_categories"].get("expense"))
        and (not word or _matches(r, word))
    ]
    rows.sort(key=_name_key)
    if sort == "used":
        rows.sort(key=lambda r: r["txn_count"], reverse=True)
    start = max(0, offset)
    shown = rows[start : start + max(1, min(limit, MAX_PAGE))]
    return {
        "payees": shown,
        "count": len(shown),
        "total": len(rows),
        "has_more": start + len(shown) < len(rows),
        "letters": _letters(rows) if sort == "name" else [],
    }
