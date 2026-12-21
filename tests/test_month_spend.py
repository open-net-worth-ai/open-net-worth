"""`month_spend_daily`: this month's spend by day, beside last month's by the same day.

Its days must sum to the month's `expense_total` (the Reports Overview's own figure), and
last month is compared through the same day of the month, clamped to its length."""

from __future__ import annotations

import datetime as _dt

import pytest

from backend.db.transaction_store import TransactionStore
from backend.services import categories as cat_mod
from backend.services import ledger as ledger_svc
from backend.services import month_spend, reports_rollup


@pytest.fixture
def book(db_isolated, monkeypatch):
    monkeypatch.setattr(month_spend, "user_today", lambda: _dt.date(2026, 3, 31))
    bank = ledger_svc.accounts.create(
        {
            "name": "Everyday",
            "kind": "asset",
            "type": "cash",
            "currency": "SGD",
            "initial_balance": 20_000.0,
            "initial_balance_date": "2026-01-01",
        }
    )
    saver = ledger_svc.accounts.create(
        {
            "name": "Saver",
            "kind": "asset",
            "type": "cash",
            "currency": "SGD",
            "initial_balance": 0.0,
            "initial_balance_date": "2026-01-01",
        }
    )
    food = cat_mod.create_category(label="Food")
    return {"bank": bank["id"], "saver": saver["id"], "food": food["id"]}


def _spend(book, day: str, amount: float, category: str | None = None) -> dict:
    return ledger_svc.create_transaction(
        {
            "kind": "expense",
            "date": day,
            "description": "ACME store",
            "category": category,
            "from_account_id": book["bank"],
            "from_amount": amount,
            "from_currency": "SGD",
        }
    )


def _days(out: dict) -> dict[int, float]:
    return {d["day"]: d["spent"] for d in out["days"] if d["spent"]}


def test_days_sum_to_the_months_expense_total(book):
    _spend(book, "2026-03-02", 12.34, book["food"])
    _spend(book, "2026-03-02", 7.10)
    _spend(book, "2026-03-15", 100.0, book["food"])
    _spend(book, "2026-03-31", 0.33, book["food"])
    out = month_spend.month_spend_daily()
    assert out["month"] == "2026-03"
    assert out["base_currency"] == "SGD"
    assert len(out["days"]) == 31
    assert _days(out) == {2: 19.44, 15: 100.0, 31: 0.33}
    total = reports_rollup.month_summary("2026-03")["expense_total"]
    assert out["spent_to_date"] == pytest.approx(total) == pytest.approx(119.77)


def test_the_same_day_comparison_clamps_to_a_shorter_last_month(book):
    _spend(book, "2026-02-27", 30.0, book["food"])
    _spend(book, "2026-02-28", 20.0, book["food"])
    _spend(book, "2026-03-10", 45.0, book["food"])
    out = month_spend.month_spend_daily()
    assert out["last_month"] == "2026-02"
    assert out["last_month_to_date"] == 50.0  # Mar 31 compares with all of Feb (28 days)
    assert out["last_month_total"] == 50.0
    assert out["delta_to_date"] == -5.0


def test_future_days_read_zero_and_stay_out_of_to_date(book, monkeypatch):
    monkeypatch.setattr(month_spend, "user_today", lambda: _dt.date(2026, 3, 10))
    _spend(book, "2026-02-05", 8.0, book["food"])
    _spend(book, "2026-02-20", 99.0, book["food"])
    _spend(book, "2026-03-04", 15.0, book["food"])
    _spend(book, "2026-03-20", 60.0, book["food"])  # dated ahead of today
    out = month_spend.month_spend_daily()
    assert out["today"] == 10
    assert _days(out) == {4: 15.0}
    assert out["spent_to_date"] == 15.0
    assert out["last_month_to_date"] == 8.0
    assert out["last_month_total"] == 107.0


def test_a_transfer_and_an_uncategorized_inflow_are_not_spend(book):
    _spend(book, "2026-03-03", 25.0, book["food"])
    ledger_svc.create_transaction(
        {
            "kind": "transfer",
            "date": "2026-03-04",
            "description": "To savings",
            "from_account_id": book["bank"],
            "from_amount": 500.0,
            "from_currency": "SGD",
            "to_account_id": book["saver"],
            "to_amount": 500.0,
            "to_currency": "SGD",
        }
    )
    ledger_svc.create_transaction(
        {
            "kind": "income",
            "date": "2026-03-05",
            "description": "Salary",
            "to_account_id": book["bank"],
            "to_amount": 3000.0,
            "to_currency": "SGD",
        }
    )
    out = month_spend.month_spend_daily()
    assert _days(out) == {3: 25.0}
    assert out["spent_to_date"] == 25.0


def test_a_stale_base_stamp_is_recomputed(book):
    txn = _spend(book, "2026-03-06", 42.0, book["food"])
    TransactionStore().update_by_id(txn["id"], {"base_amount": 9999.0, "base_currency": "EUR"})
    out = month_spend.month_spend_daily()
    assert _days(out) == {6: 42.0}


def test_a_finished_month_is_whole_and_compared_with_a_whole_month(book, monkeypatch):
    monkeypatch.setattr(month_spend, "user_today", lambda: _dt.date(2026, 3, 10))
    _spend(book, "2026-01-05", 8.0, book["food"])
    _spend(book, "2026-01-31", 32.0, book["food"])
    _spend(book, "2026-02-04", 15.0, book["food"])
    _spend(book, "2026-02-28", 60.0, book["food"])  # past the 10th: a finished month has no "today"
    out = month_spend.month_spend_daily("2026-02")
    assert out["month"] == "2026-02"
    assert out["today"] is None
    assert len(out["days"]) == 28
    assert _days(out) == {4: 15.0, 28: 60.0}
    total = reports_rollup.month_summary("2026-02")["expense_total"]
    assert out["spent_to_date"] == pytest.approx(total) == 75.0
    assert out["last_month"] == "2026-01"
    assert out["last_month_to_date"] == out["last_month_total"] == 40.0
    assert out["delta_to_date"] == 35.0


def test_naming_the_current_month_reads_the_same_as_naming_none(book):
    _spend(book, "2026-03-04", 15.0, book["food"])
    assert month_spend.month_spend_daily("2026-03") == month_spend.month_spend_daily()


@pytest.mark.parametrize("ym", ["2026-13", "abcd-ef"])
def test_a_month_that_does_not_exist_is_refused_not_a_crash(book, ym):
    import json

    from fastapi.testclient import TestClient

    from backend.main import app

    q = {"queries": [{"refId": "m", "source": "month_spend_daily", "params": {"ym": ym}}]}
    res = TestClient(app).get("/api/query", params={"q": json.dumps(q)})
    assert '"status": 500' not in res.text and '"status":500' not in res.text
    assert res.status_code < 500


def test_it_is_a_source_of_the_query_endpoint(book):
    import json

    from fastapi.testclient import TestClient

    from backend.main import app

    _spend(book, "2026-03-09", 11.0, book["food"])
    q = {"queries": [{"refId": "m", "source": "month_spend_daily", "params": {}}]}
    res = TestClient(app).get("/api/query", params={"q": json.dumps(q)})
    line = json.loads(res.text.splitlines()[0])
    assert line["status"] == 200
    assert line["data"]["spent_to_date"] == 11.0
