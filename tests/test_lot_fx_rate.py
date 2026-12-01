"""A lot's cost→base rate follows the conversion that really paid for it (issue #238).

A broker converts base currency into the cost currency the moment a foreign-priced fund is
bought; the ledger's conversion legs carry the broker's rate, so the lot must too — otherwise
its paid-in-base disagrees with the base money that really left. And a rate known from a
statement can be set on the lot by hand (``update_lots`` ``fx_rate``). Synthetic data only.
"""

# ruff: noqa: F811  (the shared `isolated` fixture is imported, then requested by name)
from __future__ import annotations

import asyncio
import json
import uuid

import pytest

from backend.ai.tools import execute_tool, registry
from backend.db.account_store import AccountStore
from backend.db.lot_store import LotStore
from backend.db.realized_event_store import RealizedEventStore
from backend.db.transaction_store import TransactionStore
from backend.services import lots as lots_service
from backend.services import positions as positions_service
from tests.test_position_figures import _account, _instrument, isolated  # noqa: F401

_DAY = "2026-11-02"
# Base SGD (the shared fixture); the rates table says 1 GBP = 1.70 SGD.
_RATES = {"SGD": 1.0, "GBP": 1.70, "USD": 1.35}


@pytest.fixture
def book(isolated, monkeypatch):
    from backend.core import fx as core_fx

    monkeypatch.setattr(core_fx, "_fx_rates_loader", lambda: dict(_RATES))
    monkeypatch.setattr(lots_service, "_load_rates", lambda: dict(_RATES))
    monkeypatch.setattr(registry, "should_preview_write", lambda: False)
    inst, acct = _instrument("ACME"), _account("Broker")
    sgd = AccountStore().create(
        {"name": "Broker SGD", "kind": "asset", "type": "investment", "currency": "SGD"}
    )
    gbp = AccountStore().create(
        {"name": "Broker GBP", "kind": "asset", "type": "investment", "currency": "GBP"}
    )
    pid = positions_service.apply_position_change(
        {"type": "add", "instrument_id": inst["id"], "account_id": acct["id"], "quantity": 0}
    )["position_id"]
    return {"pid": pid, "sgd": sgd["id"], "gbp": gbp["id"]}


def _convert(book, sent: float, received: float, *, on=_DAY, reverse=False) -> None:
    src, dst = ("gbp", "sgd") if reverse else ("sgd", "gbp")
    ccy = {"sgd": "SGD", "gbp": "GBP"}
    TransactionStore().append(
        {
            "id": f"txn_{uuid.uuid4().hex[:12]}",
            "date": on,
            "kind": "transfer",
            "description": "FX conversion",
            "from_account_id": book[src],
            "from_amount": sent if not reverse else received,
            "from_currency": ccy[src],
            "to_account_id": book[dst],
            "to_amount": received if not reverse else sent,
            "to_currency": ccy[dst],
        }
    )


def _buy(book, *, quantity=100, unit_cost=10.0, on=_DAY, **extra) -> dict:
    res = lots_service.apply_lot_change(
        {
            "type": "acquire",
            "position_id": book["pid"],
            "quantity": quantity,
            "unit_cost": unit_cost,
            "cost_currency": "GBP",
            "acquired_at": on,
            "funding_account_id": book["gbp"],
            **extra,
        }
    )
    assert res.get("ok"), res
    return LotStore().find_by_id(res["lot_id"])


def _update_lots(**inp) -> dict:
    text, _ = asyncio.run(execute_tool("update_lots", inp, tool_use_id="toolu_lot_fx"))
    return json.loads(text)


def test_a_buy_paid_from_a_same_day_conversion_takes_its_rate(book):
    # Two fills pooled: 1,200 + 510 SGD bought 700 + 300 GBP → 1.71 SGD per GBP, not 1.70.
    _convert(book, 1200.0, 700.0)
    _convert(book, 510.0, 300.0)

    lot = _buy(book)

    assert lot["fx_rate"] == pytest.approx(1710.0 / 1000.0)
    assert lot["base_currency"] == "SGD"


def test_without_a_conversion_the_rates_table_still_decides(book):
    _convert(book, 1200.0, 700.0, on="2026-11-01")  # another day
    _convert(book, 1200.0, 700.0, reverse=True)  # selling GBP back paid for nothing

    lot = _buy(book)

    assert lot["fx_rate"] == pytest.approx(1.70)


def test_a_stated_rate_wins_over_the_conversion(book):
    _convert(book, 1200.0, 700.0)

    lot = _buy(book, fx_rate=1.72)

    assert lot["fx_rate"] == pytest.approx(1.72)


def test_update_lots_sets_a_known_real_rate(book):
    lot = _buy(book)

    res = _update_lots(lot_id=lot["id"], fx_rate=1.7123)

    assert res["ok"] is True
    stored = LotStore().find_by_id(lot["id"])
    assert stored["fx_rate"] == pytest.approx(1.7123)
    assert (stored["unit_cost"], stored["original_qty"]) == (10.0, 100.0)


def test_update_lots_card_shows_the_rate_change(book, monkeypatch):
    lot = _buy(book)
    monkeypatch.setattr(
        registry, "should_preview_write", lambda: not registry.is_redeeming_approval()
    )

    _, proposed = asyncio.run(
        execute_tool("update_lots", {"lot_id": lot["id"], "fx_rate": 1.7123}, tool_use_id="t1")
    )

    assert proposed is not None
    assert "fx_rate" in json.dumps(proposed)
    assert LotStore().find_by_id(lot["id"])["fx_rate"] == pytest.approx(1.70)


@pytest.mark.parametrize("rate", [1 / 1.70, 1000.0])
def test_an_inverted_or_absurd_rate_is_refused(book, rate):
    lot = _buy(book)

    res = _update_lots(lot_id=lot["id"], fx_rate=rate)

    assert res.get("ok") is not True and "fx_rate" in json.dumps(res)
    assert LotStore().find_by_id(lot["id"])["fx_rate"] == pytest.approx(1.70)


def test_a_new_cost_keeps_a_stated_rate(book):
    lot = _buy(book)
    assert _update_lots(lot_id=lot["id"], fx_rate=1.65)["ok"] is True
    _convert(book, 1710.0, 1000.0)  # even with a conversion on the day now in the book

    res = _update_lots(lot_id=lot["id"], unit_cost=10.5)

    assert res["ok"] is True
    assert LotStore().find_by_id(lot["id"])["fx_rate"] == pytest.approx(1.65)


def test_a_new_cost_currency_restamps_from_the_conversion(book):
    lot = lots_service.apply_lot_change(
        {
            "type": "acquire",
            "position_id": book["pid"],
            "quantity": 100,
            "unit_cost": 10.0,
            "cost_currency": "SGD",
            "acquired_at": _DAY,
            "funding_account_id": book["gbp"],
        }
    )
    _convert(book, 1710.0, 1000.0)

    res = _update_lots(lot_id=lot["lot_id"], cost_currency="GBP")

    assert res["ok"] is True
    assert LotStore().find_by_id(lot["lot_id"])["fx_rate"] == pytest.approx(1.71)


def test_a_null_rate_from_the_form_keeps_the_stamp(book):
    lot = _buy(book, fx_rate=1.65)

    res = lots_service.apply_lot_change(
        {"type": "amend", "lot_id": lot["id"], "fx_rate": None, "note": "x"}
    )

    assert res.get("ok"), res
    assert LotStore().find_by_id(lot["id"])["fx_rate"] == pytest.approx(1.65)


def test_a_mistyped_conversion_is_not_the_lots_rate(book):
    _convert(book, 1200.0, 7.0)  # a leg missing two zeros: 171 SGD per GBP

    lot = _buy(book)

    assert lot["fx_rate"] == pytest.approx(1.70)


def test_a_sold_lots_rate_moves_only_the_base_gain(book):
    lot = _buy(book)
    sold = lots_service.apply_lot_change(
        {
            "type": "dispose",
            "position_id": book["pid"],
            "quantity": 40,
            "proceeds_per_unit": 12.0,
            "proceeds_currency": "GBP",
            "disposed_at": _DAY,
            "method": "fifo",
        }
    )
    assert sold.get("ok"), sold
    before = RealizedEventStore().query_events(position_id=book["pid"])[0]

    res = _update_lots(lot_id=lot["id"], fx_rate=1.60)

    assert res["ok"] is True
    after = RealizedEventStore().query_events(position_id=book["pid"])[0]
    assert after["realized_gain"] == before["realized_gain"]  # 80 GBP, unchanged
    # Basis in base fell by 40 × 10 × (1.70 − 1.60) = 40 SGD, so the base gain rose by 40.
    assert after["realized_gain_base"] == pytest.approx(before["realized_gain_base"] + 40.0)


@pytest.mark.parametrize("kind", ["drp", "transfer_in", "opening"])
def test_only_a_buy_takes_the_conversions_rate(book, kind):
    _convert(book, 1200.0, 700.0)

    lot = _buy(book, kind=kind)

    assert lot["fx_rate"] == pytest.approx(1.70)


def test_a_rate_only_correction_keeps_a_foreign_sales_native_gain(book, monkeypatch):
    lot = _buy(book)
    sold = lots_service.apply_lot_change(
        {
            "type": "dispose",
            "position_id": book["pid"],
            "quantity": 40,
            "proceeds_per_unit": 16.0,
            "proceeds_currency": "USD",
            "disposed_at": _DAY,
            "method": "fifo",
        }
    )
    assert sold.get("ok"), sold
    before = RealizedEventStore().query_events(position_id=book["pid"])[0]
    moved = {**_RATES, "USD": 1.35, "GBP": 1.90}  # GBP→USD moved since the sale
    monkeypatch.setattr(lots_service, "_load_rates", lambda: dict(moved))

    lot_now = LotStore().find_by_id(lot["id"])
    card = lots_service.preview_sold_lot_amend(lot_now, {"fx_rate": 1.60})
    res = _update_lots(lot_id=lot["id"], fx_rate=1.60)

    assert res["ok"] is True
    after = RealizedEventStore().query_events(position_id=book["pid"])[0]
    assert after["realized_gain"] == before["realized_gain"]
    assert after["realized_gain_base"] == pytest.approx(before["realized_gain_base"] + 40.0)
    assert card[0]["realized_gain_base_after"] == after["realized_gain_base"]
