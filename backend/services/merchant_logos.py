"""Merchant logos: which payee is which brand, and that brand's logo.

The logo host publishes ``merchants.json`` — every brand it has a logo for, with the names it
goes by. This server fetches that one public file (or reads it from the whole set it keeps) and
matches payee NAMES against it here, so the host learns nothing from the matching; it is asked
only for the logo of a brand a payee matched, the first time a screen shows it.

A match is the payee's normalized name (``payees._normalize_payee``) equal to a brand name, or
that name followed only by what a bank adds (a store number, ``pte ltd``, a city). Never a
brand word somewhere inside a longer name: "Circle K" is not Circle.
"""

from __future__ import annotations

import re

from backend.db.payee_store import PayeeStore
from backend.services import logo_host
from backend.services.payees import _normalize_payee

_SLUG_RE = re.compile(r"[a-z0-9]{1,64}")
_MIN_NAME = 3  # "X" or "Go" alone would match far too much
# What a bank or card adds after a merchant's name and is not part of it.
_TRAILING_NOISE = frozenset(
    "pte ltd limited llc inc co corp company sg singapore vn vietnam hanoi saigon hcm us usa uk "
    "com www online store shop app payment payments pay sub subscription membership the ai ads "
    "travel official mall".split()
)


def _brand_names(index: dict) -> dict[str, str]:
    """Normalized brand name → slug; a name two brands share belongs to neither."""
    names: dict[str, str] = {}
    shared: set[str] = set()
    for slug, aliases in index.get("merchants", {}).items():
        if (
            not isinstance(slug, str)
            or not _SLUG_RE.fullmatch(slug)
            or not isinstance(aliases, list)
        ):
            continue
        for alias in aliases:
            norm = _normalize_payee(str(alias))
            if len(norm) < _MIN_NAME:
                continue
            if names.get(norm, slug) != slug:
                shared.add(norm)
            names[norm] = slug
    return {name: slug for name, slug in names.items() if name not in shared}


def match(name: str, brands: dict[str, str]) -> str | None:
    """The slug of the brand a payee name is, or None."""
    words = _normalize_payee(name).split()
    while words:
        if (slug := brands.get(" ".join(words))) is not None:
            return slug
        if words[-1].isdigit() or words[-1] in _TRAILING_NOISE:
            words.pop()
            continue
        return None
    return None


def payee_logos() -> dict[str, str]:
    """``{payee_id: slug}`` for every payee that is a brand with a logo; empty when logos are off."""
    if not logo_host.enabled():
        return {}
    brands = _brand_names(logo_host.get_index())
    if not brands:
        return {}
    found: dict[str, str] = {}
    for payee in PayeeStore().all():
        slug = match(str(payee.get("name") or ""), brands)
        if slug is not None:
            found[str(payee["id"])] = slug
    return found


def get_logo(slug: str, theme: str = "light") -> bytes | None:
    """A brand's logo (WebP); None for a slug the set does not list, or when logos are off."""
    if theme not in ("light", "dark") or not _SLUG_RE.fullmatch(slug):
        return None
    if slug not in logo_host.get_index().get("merchants", {}):
        return None
    return logo_host.get_file(f"{theme}/merchants/{slug}.webp")
