"""The year-end wrap: one calendar year of the book, told as a short story.

It answers "what happened to my net worth this year, and why". Every figure comes from the
service that already owns it — the net worth history, the monthly report, the period returns,
income — over ONE window: from the year's opening value to 31 December, or to today while the
year is still running. The window is a fixed calendar year, never "year to date", so the wrap
read in January is still about the year that ended.

The change is split into parts that add up exactly:

* ``saving`` — income minus spending;
* ``markets`` — the investment gain with money put in or taken out left aside;
* ``assets`` — what the owner's property and belongings gained or lost in value;
* ``vested`` — employer shares that vested, at their value on the day;
* ``added`` — accounts first tracked during the year (their opening balances);
* ``other`` — whatever is left: loan interest, corrections, holdings entered by hand.

``networth_stats``' saved / market split is not used on purpose: it is an account-only move, so
buying a stock reads there as less saved and more market.

Amounts are whole units and shares are tenths of a percent, with ``other`` taking the rounding,
so what the cards print sums to the total they print. Texts are the client's: this returns codes
and figures. Reads only; writes nothing.
"""

from __future__ import annotations

from datetime import date, timedelta

from backend.core.fx import base_currency
from backend.core.user_time import user_today
from backend.services import ledger as ledger_service
from backend.services import year_wrap_change, year_wrap_facts

SEASON_OPENS = (12, 28)
SEASON_CLOSES = (1, 31)
_TOP_CATEGORIES = 3


def _wrap_year(today: date) -> int:
    """The year a wrap opened today is about: this one from December, else the last one."""
    return today.year if today.month == SEASON_OPENS[0] else today.year - 1


def _in_season(today: date) -> bool:
    day = (today.month, today.day)
    return day >= SEASON_OPENS or day <= SEASON_CLOSES


def year_wrap_status() -> dict:
    """Whether the Dashboard offers the wrap today, and for which year. Cheap: it reads the
    transactions' dates only, so the Dashboard can ask on every load."""
    today = user_today()
    year = _wrap_year(today)
    has_data = any(
        not t.get("deleted") and str(t.get("date") or "")[:4] == str(year)
        for t in ledger_service.transactions.all()
    )
    return {
        "year": year,
        "in_season": _in_season(today) and has_data,
        "final": today.year > year,
    }


def year_wrap(year: int | None = None) -> dict:
    """The whole wrap for ``year`` (default: the one ``year_wrap_status`` names). A part the
    book cannot answer is ``None`` or empty, and its card is skipped."""
    today = user_today()
    year = year or _wrap_year(today)
    end = min(today, date(year, 12, 31))
    history = _comparable(ledger_service.net_worth_history())
    points = _year_points(history, year)
    first = _first_day(points, year)
    out: dict = {
        "year": year,
        "base_currency": base_currency(),
        "final": today.year > year,
        "from": first.isoformat(),
        "to": end.isoformat(),
        "partial": first > date(year, 1, 1),
        "net_worth": None,
        "months": None,
        "spending": None,
        "investments": None,
        "facts": [],
        "share_fact": None,
        "suggestions": [],
    }
    if first > end:
        return out
    report = _report(first, end)
    investments = _investments(first, end)
    out["net_worth"] = year_wrap_change.net_worth_change(points, report, investments, end)
    out["months"] = _months(points, report)
    out["spending"] = _spending(report)
    out["investments"] = _investments_card(investments, first, end)
    facts = year_wrap_facts.fun_facts(first, end, year_wrap_change.new_highs(history, points))
    out["facts"] = facts[: year_wrap_facts.MAX_FACTS]
    out["share_fact"] = next((f for f in facts if not f["private"]), None)
    out["suggestions"] = year_wrap_facts.suggestions(
        report, first, end, current=year == _wrap_year(today)
    )
    return out


# ── The window ──────────────────────────────────────────────────────────────────────────


def _comparable(history: list[dict]) -> list[dict]:
    """Like ``networth_stats``: points before price collection carry no market value, so a
    window straddling that boundary would read bookkeeping as a gain."""
    tracked = [p for p in history if p.get("market_tracked")]
    return tracked or history


def _year_points(history: list[dict], year: int) -> list[dict]:
    """The opening point (the last one before 1 January, else the first in the year) and every
    month-end of the year after it."""
    before = [p for p in history if p["date"] < f"{year}-01-01"]
    return before[-1:] + [p for p in history if p["date"][:4] == str(year)]


def _first_day(points: list[dict], year: int) -> date:
    """The first day the wrap covers: 1 January, or the day after a later opening point. A book
    with a single point has no change to tell, but its spending still counts from 1 January."""
    new_year = date(year, 1, 1)
    if len(points) < 2:
        return new_year
    return max(new_year, date.fromisoformat(points[0]["date"][:10]) + timedelta(days=1))


def _report(first: date, end: date) -> dict:
    from backend.services import reports_rollup

    period = f"{first:%Y-%m}:{end:%Y-%m}"
    return reports_rollup.reports_aggregates(period=period, merchant_limit=1)


def _investments(first: date, end: date) -> dict:
    from backend.services import returns, risk_metrics
    from backend.services.profile import read_profile

    benchmark = risk_metrics.preferred_benchmark(read_profile()) or None
    return returns.portfolio_returns_with_benchmark(
        benchmark=benchmark, date_from=first.isoformat(), date_to=end.isoformat()
    )


# ── The other cards ─────────────────────────────────────────────────────────────────────


def _months(points: list[dict], report: dict) -> dict | None:
    """Net worth's change month by month, the best and the hardest one, and the savings rate."""
    changes = [
        {"ym": b["date"][:7], "delta": round(b["net_worth"] - a["net_worth"])}
        for a, b in zip(points, points[1:])
    ]
    if len(changes) < 3:
        return None
    widest = max(abs(c["delta"]) for c in changes) or 1
    savings = report["period"]["savings"]
    return {
        "bars": [{**c, "bar": round(abs(c["delta"]) / widest * 100, 1)} for c in changes],
        "best": max(changes, key=lambda c: c["delta"]),
        "hardest": min(changes, key=lambda c: c["delta"]),
        "savings_rate_pct": round(savings["rate_pct"], 1) if savings["known"] else None,
    }


def _spending(report: dict) -> dict | None:
    period = report["period"]
    total = period["expense_total"]
    if total <= 0:
        return None
    rows = [r for r in period["expense_rows"] if r["key"]][:_TOP_CATEGORIES]
    return {
        "total": round(total),
        "categories": [
            {
                "label": r["label"],
                "amount": round(r["amount"]),
                "pct": round(r["amount"] / total * 100, 1),
            }
            for r in rows
        ],
    }


def _investments_card(result: dict, first: date, end: date) -> dict | None:
    """The year's time-weighted return beside the benchmark's, both for the period (never
    annualized), and dividends received. None when nothing was held and nothing was paid."""
    from backend.services import income

    received = income.income_summary(date_from=first.isoformat(), date_to=end.isoformat())
    dividends = round((received.get("by_kind") or {}).get("dividend", 0.0))
    held = any(result.get(k) for k in ("start_value", "end_value", "period_gain_base"))
    twr = result.get("twr") if held else None
    return_pct = round(twr["period_return"] * 100, 1) if twr else None
    if return_pct is None and dividends <= 0:
        return None
    bench = ((result.get("comparison") or {}).get("benchmark") or {}) if twr else {}
    bench_twr = bench.get("twr")
    bench_pct = round(bench_twr["period_return"] * 100, 1) if bench_twr else None
    ahead = None
    if return_pct is not None and bench_pct is not None:
        ahead = round(return_pct - bench_pct, 1)
    return {
        "return_pct": return_pct,
        "benchmark": bench.get("symbol") if bench_pct is not None else None,
        "benchmark_pct": bench_pct,
        "ahead_points": ahead,
        "dividends": dividends if dividends > 0 else None,
    }
