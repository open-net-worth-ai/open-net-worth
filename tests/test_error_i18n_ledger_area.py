"""Errors a person triggers from the Accounts, Assets, Imports and Dedup screens carry
``detail_i18n`` beside their English ``detail`` (``backend/api/error_i18n.py``)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def _iso(db_isolated):
    """Isolate the ledger stores from the shared data dir."""


def _account(name: str, **extra) -> dict:
    body = {
        "name": name,
        "kind": "asset",
        "type": "cash",
        "currency": "SGD",
        "initial_balance": 100,
        **extra,
    }
    r = client.post("/api/accounts", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_a_transfer_to_the_same_account_is_refused_with_interface_text():
    acct = _account("Wallet")
    r = client.post(
        "/api/transactions",
        json={
            "kind": "transfer",
            "date": "2026-01-02",
            "from_account_id": acct["id"],
            "to_account_id": acct["id"],
            "from_amount": 5,
            "to_amount": 5,
        },
    )
    assert r.status_code == 422, r.text
    assert r.json()["detail_i18n"] == {"key": "accounts.error.transferSameAccount"}


def test_deleting_an_account_with_transactions_names_the_count_in_its_structured_detail():
    acct = _account("Wallet")
    other = _account("Savings")
    made = client.post(
        "/api/transactions",
        json={
            "kind": "transfer",
            "date": "2026-01-02",
            "from_account_id": acct["id"],
            "to_account_id": other["id"],
            "from_amount": 5,
            "to_amount": 5,
        },
    )
    assert made.status_code == 200, made.text
    r = client.delete(f"/api/accounts/{acct['id']}")
    assert r.status_code == 409
    detail = r.json()["detail"]
    assert detail["message_i18n"]["key"] == "accounts.error.deleteHasTransactionsAndTransfers"
    assert detail["message_i18n"]["vars"]["count"] == 2
    assert detail["transaction_count"] == 2


def test_an_asset_refusal_carries_interface_text():
    r = client.post("/api/assets", json={"name": "Flat", "category": "property", "value": -5})
    assert r.status_code in (409, 422), r.text
    body = r.json()
    assert body["detail_i18n"]["key"] == "assets.error.valuePositive"


def test_a_payee_error_wrapped_by_its_router_carries_interface_text():
    r = client.post("/api/payees", json={"name": "   "})
    assert r.status_code == 422, r.text
    assert r.json()["detail_i18n"] == {"key": "accounts.error.payeeNameEmpty"}


def test_an_unknown_import_format_carries_interface_text():
    r = client.post(
        "/api/statements/preview",
        files={"file": ("x.csv", b"a,b\n1,2\n")},
        data={"format": "bogus"},
        headers={"X-Requested-With": "XMLHttpRequest"},
    )
    assert r.status_code == 422, r.text
    body = r.json()
    assert body["detail_i18n"] == {
        "key": "imports.error.unsupportedFormat",
        "vars": {"format": "bogus"},
    }


def test_a_missing_review_item_carries_interface_text():
    r = client.post("/api/matches/reviews/nope/dismiss")
    assert r.status_code == 422, r.text
    assert r.json()["detail_i18n"] == {"key": "dedup.error.reviewResolved"}
