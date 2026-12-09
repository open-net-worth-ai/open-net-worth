"""Figures the Equity screens show beside a grant or a vest, worked out once on the server.

The web drew these in the browser; a client that only draws (the iOS app) reads them here, and
both get the same numbers. Nothing here writes."""

from __future__ import annotations


def vested_pct(vested_units: float, total_units: float) -> int:
    """How much of a grant has vested, as a whole percent (the progress bar's figure)."""
    if total_units <= 0:
        return 0
    return round(vested_units / total_units * 100)


def since_grant(grant: dict, inst: dict, price_map: dict) -> dict | None:
    """The live price against the grant price, for the UNVESTED units only.

    Once units vest their cost is the FMV at vest, so comparing them to the grant price would
    mislead. None without a grant price, without unvested units, without a price, or when the
    price is in another currency than the grant (refused, never FX-approximated)."""
    grant_price = grant.get("grant_price_per_unit")
    if grant_price is None or float(grant_price) <= 0:
        return None
    if float(grant.get("unvested_units") or 0) <= 0:
        return None
    source_id = inst.get("price_source_id") or ""
    last = price_map.get(source_id) if source_id else None
    if last is None or float(last) <= 0:
        return None
    currency = (inst.get("quote_currency") or "").upper()
    if not currency or currency != (grant.get("currency") or "").upper():
        return None
    price = float(last) * float(inst.get("quote_per_unit") or 1)
    return {
        "current_price": round(price, 6),
        "current_price_currency": currency,
        "since_grant_pct": round((price - float(grant_price)) / float(grant_price) * 100, 4),
    }


def vest_gross_gain(units: float, fmv_per_unit: float, price_paid_per_unit: float) -> float:
    """The Mark vested form's gross gain: units × (FMV at vest − price paid per unit)."""
    return round(max(units, 0) * (fmv_per_unit - max(price_paid_per_unit, 0)), 2)
