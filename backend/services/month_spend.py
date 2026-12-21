"""A month's spending, day by day, beside the month before it (this month: by the same day).

Spend is exactly what the Reports Overview calls a month's spend (`reports_rollup.month_summary`'s
`expense_total`): the same budget rows, the same history, payment envelopes left out, a row
counted only while it nets to money out. Here each counted row's Activity is split by the date
of the rows behind it, so a month's days sum to that month's `expense_total` to the cent.
A day after today reports 0.
"""

from __future__ import annotations

import calendar
from datetime import date

from backend.core.fx import base_currency
from backend.core.user_time import user_today
from backend.services import planning as planning_service
from backend.services import reports_rollup

_EPSILON = 0.005


def _counted(ym: str) -> tuple[list[list[str]], list[str], float]:
    """The month's counted spending: the category ids of each counted budget row, the
    history-only categories counted on their own, and the month's `expense_total`."""
    summary = reports_rollup.month_summary(ym)
    rows, history_only = [], []
    for row in summary["expense_rows"]:
        if row["group_index"] >= 0:
            rows.append(list(row["category_ids"]) or [""])
        else:
            history_only.append(row["key"])
    return rows, history_only, summary["expense_total"]


def _daily(ym: str) -> tuple[dict[int, float], float]:
    rows, history_only, total = _counted(ym)
    raw: dict[int, float] = {}
    for day, (everything, history) in planning_service.report_activity_by_day(ym).items():
        spent = -sum(everything.get(i, 0.0) for ids in rows for i in ids)
        spent -= sum(history.get(c, 0.0) for c in history_only)
        if abs(spent) >= _EPSILON / 10:
            raw[int(day[8:10])] = spent
    days = {d: round(v, 2) for d, v in raw.items()}
    residue = round(total - sum(days.values()), 2)
    if days and abs(residue) >= _EPSILON:
        last = max(days)
        days[last] = round(days[last] + residue, 2)
    return days, total


def _ym(d: date) -> str:
    return f"{d.year}-{d.month:02d}"


def _previous(d: date) -> date:
    return date(d.year - 1, 12, 1) if d.month == 1 else date(d.year, d.month - 1, 1)


def month_spend_daily(ym: str | None = None) -> dict:
    """One month's spend by day beside the month before it: the user's current month, or `ym`.

    The current month runs to today (a later day reads 0) and is compared with last month through
    the same day, clamped to its length. A finished month is whole, compared with a whole month,
    and has no `today`."""
    today = user_today()
    first = date.fromisoformat(f"{ym}-01") if ym else today.replace(day=1)
    is_current = _ym(first) == _ym(today)
    length = calendar.monthrange(first.year, first.month)[1]
    counted = today.day if is_current else length if first < today else 0
    spent, _total = _daily(_ym(first))
    prev = _previous(first)
    prev_days, prev_total = _daily(_ym(prev))
    prev_length = calendar.monthrange(prev.year, prev.month)[1]
    through = min(counted, prev_length) if is_current else prev_length
    to_date = round(sum(v for d, v in spent.items() if d <= counted), 2)
    last_to_date = round(sum(v for d, v in prev_days.items() if d <= through), 2)
    return {
        "month": _ym(first),
        "base_currency": base_currency(),
        "today": today.day if is_current else None,
        "days": [
            {"day": d, "spent": spent.get(d, 0.0) if d <= counted else 0.0}
            for d in range(1, length + 1)
        ],
        "spent_to_date": to_date,
        "last_month": _ym(prev),
        "last_month_to_date": last_to_date,
        "last_month_total": prev_total,
        "delta_to_date": round(to_date - last_to_date, 2),
    }
