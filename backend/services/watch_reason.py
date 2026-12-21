"""watch_reason — the one thing worth a look on a watched name today, or nothing.

The quote board's rows carry price and move; this is the line under a name only when something
holds: it is in your buy zone, near a price you asked to be told about, about to report earnings,
near its 52-week high or low, or trading far more than usual. The thresholds are the pulse's own
(`watch_rules`), so Intel and the board never disagree. A plain big move is left out: the row
already shows it. Most names have no reason, which is what makes the ones that do stand out.
"""

from __future__ import annotations

from datetime import datetime

from backend.services import watch_rules as rules
from backend.services.watch_intent import in_buy_zone


def _buy_zone(snap: dict, intent: dict | None) -> dict | None:
    if not in_buy_zone(snap.get("price"), intent):
        return None
    return {"kind": "buy_zone", "text": "In your buy zone"}


def _alert(snap: dict, alerts: list[dict]) -> dict | None:
    near = rules.nearest_alert(snap.get("price"), alerts)
    if near is None or abs(near["distance_pct"]) > rules.ALERT_NEAR_PCT:
        return None
    pct = round(abs(near["distance_pct"]), 1)
    return {
        "kind": "alert_near",
        "level": near["level"],
        "pct": pct,
        "text": f"{pct:.1f}% from your {near['level']:g} alert",
    }


def _earnings(snap: dict, now: datetime) -> dict | None:
    days = rules.days_until(snap.get("earnings_at"), now)
    if days is None or not 0 <= days <= rules.EARNINGS_WINDOW_DAYS:
        return None
    when = "today" if days == 0 else "tomorrow" if days == 1 else f"in {days} days"
    return {"kind": "earnings", "days": days, "text": f"Earnings {when}"}


def _extreme(snap: dict) -> dict | None:
    price = snap.get("price")
    from_high = rules.pct_from(price, snap.get("week52_high"))
    from_low = rules.pct_from(price, snap.get("week52_low"))
    if from_high is not None and from_high >= -rules.NEAR_EXTREME_PCT:
        return {"kind": "near_high", "text": "Near its 52-week high"}
    if from_low is not None and from_low <= rules.NEAR_LOW_PCT:
        return {"kind": "near_low", "text": "Near its 52-week low"}
    return None


def _volume(pace: float | None) -> dict | None:
    if pace is None or pace < rules.VOLUME_SURGE_RATIO:
        return None
    return {"kind": "volume", "pace": round(pace, 1), "text": f"{pace:.1f}× its usual volume"}


def reason_for(
    snap: dict | None,
    *,
    asset_class: str | None,
    alerts: list[dict] | None,
    intent: dict | None,
    now: datetime,
) -> dict | None:
    """``{kind, text, …the figures behind it}``: what you asked for first, then what is coming,
    then what the market is doing. None when nothing holds."""
    if not snap:
        return None
    pace = rules.volume_pace(snap, now)
    if rules.split_suspect(rules.day_pct(snap), pace, asset_class):
        return _earnings(snap, now)  # every price-based rule would be wrong today
    return (
        _buy_zone(snap, intent)
        or _alert(snap, alerts or [])
        or _earnings(snap, now)
        or _extreme(snap)
        or _volume(pace)
    )
