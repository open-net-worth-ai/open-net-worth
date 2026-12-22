"""A position with no price is valued at cost and listed — never silently 0 (synthetic data only).

The scar (issue #267): `row_base_value` read a never-priced position as quantity × 0, so
`/api/net-worth` dropped by the cost of a fresh buy while `/api/returns` valued the same position
at cost and reported it. ADR 2026-12-12-a-position-with-no-price-is-valued-at-cost-and-listed.
"""

# ruff: noqa: F811  (the shared `isolated` fixture is imported, then requested by name)
from __future__ import annotations

import pytest

from backend.db.account_store import AccountStore
from backend.services import ledger as ledger_service
from backend.services import lots as lots_service
from backend.services import positions as positions_service
from tests.test_position_figures import _account, _instrument, isolated  # noqa: F401


@pytest.fixture
def book(isolated, monkeypatch):
    from backend.core import fx as core_fx

    monkeypatch.setattr(core_fx, "_fx_rates_loader", lambda: {"SGD": 1.0})
    inst, acct = _instrument("ACME"), _account("Broker")
    cash = AccountStore().create(
        {
            "name": "Broker cash",
            "kind": "asset",
            "type": "investment",
            "currency": "SGD",
            "initial_balance": 300,
        }
    )
    pid = positions_service.apply_position_change(
        {"type": "add", "instrument_id": inst["id"], "account_id": acct["id"], "quantity": 0}
    )["position_id"]
    return {"pid": pid, "cash": cash["id"], "iid": inst["id"]}


def _buy(book, quantity=2, unit_cost=100):
    lots_service.apply_lot_change(
        {
            "type": "acquire",
            "position_id": book["pid"],
            "quantity": quantity,
            "unit_cost": unit_cost,
            "cost_currency": "SGD",
            "acquired_at": "2026-01-05",
            "funding_account_id": book["cash"],
        }
    )


def test_an_unpriced_position_counts_at_cost_and_is_listed(book):
    before = ledger_service.net_worth("SGD", book=None)["net_worth"]
    _buy(book)
    nw = ledger_service.net_worth("SGD", book=None)
    assert nw["breakdown"]["market_positions"] == 200.0
    assert nw["net_worth"] == before  # cash moved into a holding; nothing was spent
    [row] = nw["breakdown"]["unpriced_positions"]
    assert row["instrument_id"] == book["iid"]
    assert row["source"] == "cost" and row["value_base"] == 200.0


def test_a_priced_row_keeps_its_market_value_and_an_as_of_price_wins():
    row = {"quantity": 2, "price": 150.0, "currency": "SGD", "cost_basis": 100}
    assert ledger_service.row_base_value(row, "SGD") == 300.0
    assert ledger_service.row_base_value(row, "SGD", price=0.0) == 0.0  # explicit as-of: untouched
    assert ledger_service.row_base_value({**row, "price": 0}, "SGD") == 200.0


def test_no_price_and_no_cost_is_zero_and_says_so():
    row = {"quantity": 3, "price": 0, "currency": "SGD", "cost_basis": 0}
    assert ledger_service.unpriced_fallback(row, "SGD") == (0.0, "none")
    assert ledger_service._is_unpriced(row)
