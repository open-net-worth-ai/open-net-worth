"""The year wrap's fun facts and its suggestions for the year ahead (``services/year_wrap``).

Both are fixed rules over the owner's own book: no model, no comparison with other people, and
never a word on what to buy or sell. Each returns a code and its figures; the client writes the
sentence. A fact that names someone the owner pays is ``private``, so a shared picture leaves it
out unless they ask for it.
"""

from __future__ import annotations

from collections import Counter
from datetime import date, timedelta

from backend.services import ledger as ledger_service

MAX_FACTS = 3
MAX_SUGGESTIONS = 3
_MIN_PURCHASES = 20
_MIN_VISITS = 5
# A longer run without a purchase is a stretch nobody recorded, not a feat.
_LONGEST_REAL_STREAK = 30
_MIN_DAYS = 60
_GROWTH = 1.25
_MIN_SHARE = 0.03
_THIN_BUFFER_MONTHS = 3
_MANY_UNCATEGORIZED = 10


def fun_facts(first: date, end: date, new_highs: int) -> list[dict]:
    """Every fact the year can back, the most telling first."""
    purchases = _purchases(first, end)
    facts = [_top_payee(purchases), *_quiet_days(purchases), _new_high(new_highs)]
    facts += [_busiest_weekday(purchases), _currencies(purchases)]
    return [f for f in facts if f]


def _purchases(first: date, end: date) -> list[dict]:
    lo, hi = first.isoformat(), end.isoformat()
    return [
        t
        for t in ledger_service.transactions.all()
        if not t.get("deleted")
        and t.get("kind") == "expense"
        and lo <= str(t.get("date") or "")[:10] <= hi
    ]


def _fact(code: str, *, private: bool = False, **figures) -> dict:
    return {"code": code, "private": private, **figures}


def _top_payee(purchases: list[dict]) -> dict | None:
    from backend.services import payee_registry

    visits = Counter(t["payee_id"] for t in purchases if t.get("payee_id"))
    if not visits:
        return None
    payee_id, count = visits.most_common(1)[0]
    name = payee_registry.payee_names().get(payee_id)
    if count < _MIN_VISITS or not name:
        return None
    return _fact("top_payee", private=True, name=name, count=count)


def _quiet_days(purchases: list[dict]) -> list[dict]:
    """Days without a purchase, and the longest run of them, between the first and the last
    purchase recorded — days before the owner started recording are not days they spent
    nothing."""
    if len(purchases) < _MIN_PURCHASES:
        return []
    days = sorted({date.fromisoformat(str(t["date"])[:10]) for t in purchases})
    span = (days[-1] - days[0]).days + 1
    gaps = [((b - a).days - 1, a) for a, b in zip(days, days[1:])]
    longest, after = max(gaps, key=lambda g: g[0], default=(0, days[0]))
    if span < _MIN_DAYS or longest > _LONGEST_REAL_STREAK:
        return []
    out = []
    if span > len(days):
        out.append(_fact("no_spend_days", count=span - len(days)))
    if longest >= 3:
        start = after + timedelta(days=1)
        until = after + timedelta(days=longest)
        run = {"from": start.isoformat(), "to": until.isoformat()}
        out.append(_fact("no_spend_streak", count=longest, **run))
    return out


def _new_high(count: int) -> dict | None:
    return _fact("new_highs", count=count) if count >= 2 else None


def _busiest_weekday(purchases: list[dict]) -> dict | None:
    """The weekday with the most purchases (0 = Monday). Counted, not summed: one rent payment
    would otherwise decide it."""
    if len(purchases) < _MIN_PURCHASES:
        return None
    by_day = Counter(date.fromisoformat(str(t["date"])[:10]).weekday() for t in purchases)
    weekday, count = by_day.most_common(1)[0]
    return _fact("busiest_weekday", weekday=weekday, count=count)


def _currencies(purchases: list[dict]) -> dict | None:
    used = {str(t.get("from_currency") or "").upper() for t in purchases} - {""}
    return _fact("currencies", count=len(used)) if len(used) >= 2 else None


# ── Suggestions ─────────────────────────────────────────────────────────────────────────


def suggestions(report: dict, first: date, end: date, *, current: bool) -> list[dict]:
    """Up to three things that would help next year, the most pressing first. ``current`` is
    False for an older wrap, where today's cash buffer has nothing to say."""
    found = [
        _overspent(report),
        _thin_buffer() if current else None,
        _category_grew(report),
        _uncategorized(first, end),
        _one_more_point(report),
    ]
    return [s for s in found if s][:MAX_SUGGESTIONS]


def _overspent(report: dict) -> dict | None:
    period = report["period"]
    over = round(period["expense_total"] - period["income_total"])
    if period["income_total"] <= 0 or over <= 0:
        return None
    return {"code": "overspent", "amount": over}


def _thin_buffer() -> dict | None:
    from backend.services import cashflow

    months = cashflow.cash_runway()["months"]
    if months is None or months >= _THIN_BUFFER_MONTHS:
        return None
    return {"code": "thin_buffer", "months": round(months, 1)}


def _category_grew(report: dict) -> dict | None:
    """The category whose monthly average rose most from the first half of the year to the
    second: by a quarter at least, big enough to matter, and spent on in most of those months
    (one annual bill is not a trend). The month in progress is left out."""
    current = report["current_month"]
    points = [p for p in report["points"] if p["ym"] != current]
    half = len(points) // 2
    if half < 3:
        return None
    early, late = points[:half], points[-half:]
    monthly = sum(p["expense_total"] for p in late) / half
    best, rise = None, 0.0
    for key, label in {r["key"]: r["label"] for p in late for r in p["expense_rows"]}.items():
        now = [r["amount"] for p in late for r in p["expense_rows"] if r["key"] == key]
        was = [r["amount"] for p in early for r in p["expense_rows"] if r["key"] == key]
        before, after = sum(was) / half, sum(now) / half
        steady = len(now) * 2 > half and len(was) * 2 > half
        if not key or not steady or after < before * _GROWTH or after - before <= rise:
            continue
        if after - before >= monthly * _MIN_SHARE:
            best = {"label": label, "before": round(before), "after": round(after)}
            rise = after - before
    return {"code": "category_grew", **best} if best else None


def _uncategorized(first: date, end: date) -> dict | None:
    summary = ledger_service.uncategorized_summary(first.isoformat(), end.isoformat(), limit=0)
    count = summary["count"]
    return {"code": "uncategorized", "count": count} if count >= _MANY_UNCATEGORIZED else None


def _one_more_point(report: dict) -> dict | None:
    """What saving one more percent of income is worth over a year."""
    period = report["period"]
    months = len(period["months"])
    worth = round(period["income_total"] / months * 12 / 100) if months else 0
    if worth <= 0 or period["income_total"] <= period["expense_total"]:
        return None
    return {"code": "one_more_point", "amount": worth}
