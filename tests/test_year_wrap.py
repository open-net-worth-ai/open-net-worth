"""The year-end wrap (`services/year_wrap`): the window is the calendar year, the parts of the
change add up to it, and what a picture may show is marked. Synthetic books only."""

from __future__ import annotations

import json
from datetime import date

import pytest
from fastapi.testclient import TestClient

from backend.core import user_time
from backend.main import app
from backend.services import accounts as accounts_service
from backend.services import categories as cat_mod
from backend.services import ledger as ledger_svc
from backend.services import year_wrap, year_wrap_change, year_wrap_facts

client = TestClient(app)


def _at(monkeypatch, day: str) -> None:
    """Every reader of the user's clock, however it imported it."""
    from datetime import datetime, timezone

    now = datetime.fromisoformat(f"{day}T12:00:00").replace(tzinfo=timezone.utc)
    monkeypatch.setattr(user_time, "user_now", lambda: now)


def _account(name: str, balance: float, day: str, kind: str = "cash") -> dict:
    return accounts_service.create_account(
        {
            "name": name,
            "kind": "asset",
            "type": kind,
            "currency": "SGD",
            "initial_balance": balance,
            "initial_balance_date": day,
        }
    )


def _txn(kind: str, account: dict, day: str, amount: float, category=None, payee="ACME store"):
    leg = "from" if kind == "expense" else "to"
    return ledger_svc.create_transaction(
        {
            "kind": kind,
            "date": day,
            "description": payee,
            "category": category,
            f"{leg}_account_id": account["id"],
            f"{leg}_amount": amount,
            f"{leg}_currency": "SGD",
        }
    )


@pytest.fixture
def book(db_isolated, monkeypatch):
    """10,000 at the start of 2026; 1,000 in and 400 out every month."""
    _at(monkeypatch, "2026-12-29")
    bank = _account("Everyday", 10_000.0, "2025-11-15")
    food = cat_mod.create_category(label="Food")
    pay = cat_mod.create_category(label="Salary", kind="income")
    for month in range(1, 13):
        _txn("income", bank, f"2026-{month:02d}-01", 1_000.0, pay["id"], "ACME Corp")
        _txn("expense", bank, f"2026-{month:02d}-10", 400.0, food["id"])
    return {"bank": bank, "food": food["id"]}


def _parts(wrap: dict) -> dict[str, int]:
    return {p["key"]: p["amount"] for p in wrap["net_worth"]["parts"]}


# ── When it is offered ────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("day", "in_season", "year", "final"),
    [
        ("2026-12-27", False, 2026, False),
        ("2026-12-28", True, 2026, False),
        ("2026-12-31", True, 2026, False),
        ("2027-01-01", True, 2026, True),
        ("2027-01-31", True, 2026, True),
        ("2027-02-01", False, 2026, True),
    ],
)
def test_season_runs_from_28_december_to_31_january(book, monkeypatch, day, in_season, year, final):
    _at(monkeypatch, day)
    assert year_wrap.year_wrap_status() == {"year": year, "in_season": in_season, "final": final}


def test_a_book_with_nothing_in_the_year_is_not_offered_a_wrap(db_isolated, monkeypatch):
    _at(monkeypatch, "2026-12-29")
    assert year_wrap.year_wrap_status()["in_season"] is False


# ── The change and its parts ──────────────────────────────────────────────────


def test_saving_explains_a_cash_only_year(book):
    nw = year_wrap.year_wrap()["net_worth"]
    assert (nw["start"], nw["end"], nw["delta"], nw["pct"]) == (10_000, 17_200, 7_200, 72.0)
    assert (nw["direction"], nw["driver"]) == ("up", "saving")
    assert [(p["key"], p["amount"]) for p in nw["parts"]] == [("saving", 7_200), ("markets", 0)]


def test_in_january_it_is_still_about_the_year_that_ended(book, monkeypatch):
    _at(monkeypatch, "2027-01-05")
    _txn("expense", book["bank"], "2027-01-03", 5_000.0, book["food"])
    out = year_wrap.year_wrap()
    assert (out["year"], out["to"], out["final"]) == (2026, "2026-12-31", True)
    assert out["net_worth"]["end"] == 17_200
    assert out["spending"]["total"] == 4_800


def test_an_account_added_in_the_year_is_not_called_saving(book):
    _account("Old savings", 50_000.0, "2026-06-15")
    parts = _parts(year_wrap.year_wrap())
    assert (parts["added"], parts["saving"]) == (50_000, 7_200)
    assert "other" not in parts


def test_parts_always_sum_to_the_change():
    parts = {"saving": 333, "markets": -1_270, "assets": 91, "vested": 0, "added": 0, "other": 13}
    delta, start = sum(parts.values()), 7_001
    pct = year_wrap_change._pct(delta, start)
    rows = year_wrap_change._parts(parts, start, pct)
    assert sum(r["amount"] for r in rows) == delta
    assert round(sum(r["points"] for r in rows), 1) == pct


@pytest.mark.parametrize(("delta", "start"), [(500, 0), (500, -2_000), (50_000, 100)])
def test_no_percentage_from_a_tiny_or_negative_start(delta, start):
    assert year_wrap_change._pct(delta, start) is None


def test_driver_pushes_the_same_way_as_the_total():
    assert year_wrap_change._driver({"saving": 5, "markets": -9}, -4) == "markets"
    assert year_wrap_change._driver({"saving": 5, "markets": -9}, 0) is None


def test_buying_a_stock_is_neither_saving_nor_a_market_gain(book):
    """The account-only split would call the purchase less saved and more market."""
    from backend.db.instrument_store import InstrumentStore
    from backend.db.price_history_store import PriceHistoryStore
    from backend.services import lots

    PriceHistoryStore().record("ACME", 100.0, day="2025-01-01")
    PriceHistoryStore().record("ACME", 110.0, day="2026-12-29")
    broker = _account("Broker", 3_000.0, "2025-11-15", "investment")
    inst = InstrumentStore().create(
        {
            "symbol": "ACME",
            "name": "Acme Corp",
            "asset_class": "equity",
            "quote_currency": "SGD",
            "price_source": "manual",
            "price_source_id": "ACME",
        }
    )
    out = lots.apply_lot_change(
        {
            "type": "acquire",
            "instrument_id": inst["id"],
            "account_id": broker["id"],
            "quantity": 20,
            "unit_cost": 100.0,
            "cost_currency": "SGD",
            "acquired_at": "2026-05-04",
            "funding_account_id": broker["id"],
        }
    )
    assert out.get("error") is None, out
    parts = _parts(year_wrap.year_wrap())
    assert (parts["saving"], parts["markets"]) == (7_200, 200)
    assert "other" not in parts


# ── The other cards ───────────────────────────────────────────────────────────


def test_a_book_that_starts_midyear_says_since_when(db_isolated, monkeypatch):
    _at(monkeypatch, "2026-12-29")
    bank = _account("Everyday", 1_000.0, "2026-08-05")
    _txn("income", bank, "2026-10-01", 500.0)
    out = year_wrap.year_wrap()
    assert (out["partial"], out["from"]) == (True, "2026-09-01")
    assert out["net_worth"]["delta"] == 500


def test_an_empty_book_answers_with_no_cards(db_isolated, monkeypatch):
    _at(monkeypatch, "2026-12-29")
    out = year_wrap.year_wrap()
    cards = ("net_worth", "months", "spending", "investments", "share_fact")
    assert [out[k] for k in cards] == [None] * 5
    assert (out["facts"], out["suggestions"]) == ([], [])


def test_months_name_the_best_and_the_hardest(book):
    _txn("expense", book["bank"], "2026-07-20", 3_000.0, book["food"])
    months = year_wrap.year_wrap()["months"]
    assert len(months["bars"]) == 12
    assert months["hardest"] == {"ym": "2026-07", "delta": -2_400}


def test_only_the_payee_fact_is_private_and_the_picture_gets_another(book):
    out = year_wrap.year_wrap()
    assert {f["code"] for f in out["facts"] if f["private"]} == {"top_payee"}
    assert out["share_fact"]["private"] is False


def test_days_nobody_recorded_are_not_a_no_spend_streak(book):
    """Purchases a month apart are gaps in the records, not thirty quiet days in a row."""
    purchases = [{"date": f"2026-{m:02d}-{d:02d}"} for m in (1, 2, 6, 7) for d in range(1, 9)]
    assert year_wrap_facts._quiet_days(purchases) == []


def test_quiet_days_count_between_the_first_and_last_purchase():
    days = [d for d in range(60) if d % 10 not in (4, 5, 6)] + [60]
    purchases = [{"date": date.fromordinal(739_000 + d).isoformat()} for d in days]
    facts = {f["code"]: f["count"] for f in year_wrap_facts._quiet_days(purchases)}
    assert facts == {"no_spend_days": 18, "no_spend_streak": 3}


# ── Suggestions ───────────────────────────────────────────────────────────────


def test_suggestions_put_overspending_first(book):
    _txn("expense", book["bank"], "2026-07-20", 9_000.0, book["food"])
    codes = [s["code"] for s in year_wrap.year_wrap()["suggestions"]]
    assert codes[0] == "overspent"
    assert "one_more_point" not in codes


def test_a_category_that_grew_steadily_is_named_but_one_big_bill_is_not(book):
    fun = cat_mod.create_category(label="Fun")["id"]
    trip = cat_mod.create_category(label="Trip")["id"]
    for month in range(1, 12):
        _txn("expense", book["bank"], f"2026-{month:02d}-12", 50.0 if month < 7 else 150.0, fun)
    _txn("expense", book["bank"], "2026-09-15", 900.0, trip)
    found = [s for s in year_wrap.year_wrap()["suggestions"] if s["code"] == "category_grew"]
    assert [s["label"] for s in found] == ["Fun"]


# ── The wire ──────────────────────────────────────────────────────────────────


def _ask(source: str, params: dict) -> dict:
    q = json.dumps({"queries": [{"refId": "A", "source": source, "params": params}]})
    r = client.get("/api/query", params={"q": q})
    return json.loads(r.text.splitlines()[0])


def test_both_sources_answer_through_the_query_route(book):
    assert _ask("year_wrap_status", {})["data"]["year"] == 2026
    line = _ask("year_wrap", {"year": 2026})
    assert (line["status"], line["data"]["net_worth"]["delta"]) == (200, 7_200)
