"""How far net worth moved over the wrapped year, and which parts moved it
(``services/year_wrap``; the parts are defined there). ``other`` is what the named parts leave
over, so the parts always sum to the total they are printed under."""

from __future__ import annotations

import logging
from datetime import date

from backend.core.errors import OpenNetWorthError
from backend.core.fx import base_currency, to_base
from backend.services import ledger as ledger_service
from backend.services.fx_cache import load_fx_cache

_log = logging.getLogger(__name__)

# Past this a percentage says more about a tiny opening value than about the year.
_MAX_PCT = 1000.0
_ALWAYS_SHOWN = ("saving", "markets")


def net_worth_change(points: list[dict], report: dict, investments: dict, end: date) -> dict | None:
    if len(points) < 2:
        return None
    after, until = points[0]["date"][:10], end.isoformat()
    start_value, end_value = round(points[0]["net_worth"]), round(points[-1]["net_worth"])
    delta = end_value - start_value
    period = report["period"]
    base, rates = base_currency(), load_fx_cache()
    parts = {
        "saving": round(period["income_total"] - period["expense_total"]),
        "markets": round(investments.get("period_gain_base") or 0.0),
        "assets": round(_assets_gain(after, until, base, rates)),
        "vested": round(_vested(after, until, base, rates)),
        "added": round(_accounts_added(after, until, base, rates)),
    }
    parts["other"] = delta - sum(parts.values())
    pct = _pct(delta, start_value)
    return {
        "start": start_value,
        "end": end_value,
        "delta": delta,
        "pct": pct,
        "direction": "up" if delta > 0 else "down" if delta < 0 else "flat",
        "parts": _parts(parts, start_value, pct),
        "driver": _driver(parts, delta),
    }


def _pct(delta: float, start: float) -> float | None:
    if start <= 0:
        return None
    pct = round(delta / start * 100, 1)
    return pct if abs(pct) <= _MAX_PCT else None


def _parts(parts: dict[str, int], start: float, pct: float | None) -> list[dict]:
    """Each part with its size as points of the opening value, and as a share of the widest
    bar. Saving and markets are always listed; the others only when they are not nil."""
    points: dict[str, float | None] = dict.fromkeys(parts)
    if pct is not None:
        shares = {k: round(v / start * 100, 1) for k, v in parts.items() if k != "other"}
        points = {**shares, "other": round(pct - sum(shares.values()), 1)}
    widest = max(abs(v) for v in parts.values()) or 1
    return [
        {"key": k, "amount": v, "points": points[k], "bar": round(abs(v) / widest * 100, 1)}
        for k, v in parts.items()
        if v or k in _ALWAYS_SHOWN
    ]


def _driver(parts: dict[str, int], delta: int) -> str | None:
    """The part that pushed the same way as the total, and hardest."""
    same_way = {k: abs(v) for k, v in parts.items() if v * delta > 0}
    return max(same_way, key=lambda k: same_way[k]) if same_way else None


def _assets_gain(after: str, until: str, base: str, rates: dict) -> float:
    """What property and belongings gained in value: a purchase or a sale is money changing
    shape, so it is netted out exactly as the All assets return does."""
    from backend.services import returns_owned_assets as owned

    assets = owned.valued_assets()
    moved = sum(amount for _, amount in owned.flows(assets, after, until, base, rates))
    opening = owned.value_on(assets, after, base, rates)
    return owned.value_on(assets, until, base, rates) - opening + moved


def _vested(after: str, until: str, base: str, rates: dict) -> float:
    """Shares that vested, at the vest-day value — pay that arrived as shares, so neither
    saving nor a market gain."""
    from backend.services import equity

    total = 0.0
    for vest in equity.vest_history()["items"]:
        if after < str(vest["vest_date"] or "")[:10] <= until and vest["fmv_per_unit"]:
            worth = float(vest["fmv_per_unit"]) * vest["units"]
            total += _in_base(worth, vest["fmv_currency"], base, rates)
    return total


def _accounts_added(after: str, until: str, base: str, rates: dict) -> float:
    """Opening balances of accounts first tracked inside the window. Without this an account
    the owner only got round to adding in June would read as money made in June."""
    openings = {
        a["opening_txn_id"]: a["id"]
        for a in ledger_service.accounts.query_accounts()
        if a.get("opening_txn_id")
    }
    total = 0.0
    for t in ledger_service.transactions.all():
        account_id = openings.get(t.get("id") or "")
        if account_id is None or t.get("deleted"):
            continue
        if not after < str(t.get("date") or "")[:10] <= until:
            continue
        for leg, sign in (("to", 1), ("from", -1)):
            amount = t.get(f"{leg}_amount")
            if t.get(f"{leg}_account_id") == account_id and amount is not None:
                total += sign * _in_base(float(amount), t.get(f"{leg}_currency"), base, rates)
    return total


def _in_base(amount: float, currency: str | None, base: str, rates: dict) -> float:
    """At the current rate, as the history values balances. With no rate the amount stays in
    ``other`` rather than being counted in the wrong currency."""
    try:
        return to_base(amount, currency or base, base, rates=rates)
    except OpenNetWorthError:
        _log.warning("year wrap: no exchange rate; an amount stays in 'other'")
        return 0.0


def new_highs(history: list[dict], points: list[dict]) -> int:
    """How many of the year's month-ends closed higher than every one before them."""
    if len(points) < 2:
        return 0
    best = max(p["net_worth"] for p in history if p["date"] <= points[0]["date"])
    highs = 0
    for p in points[1:]:
        if p["net_worth"] > best:
            best, highs = p["net_worth"], highs + 1
    return highs
