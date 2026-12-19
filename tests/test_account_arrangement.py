"""How the Accounts list is arranged: the owner's order, the sort, and grouping by institution
(ADR 2026-12-19-account-order-is-one-record-per-book)."""

from __future__ import annotations

import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api.ledger import router
from backend.db.account_store import AccountStore
from backend.db.engine import get_engine
from backend.db.portable_bridge import BRIDGED
from backend.services import account_arrangement as svc

URL = "/api/accounts/arrangement"


@pytest.fixture()
def client(db_isolated):
    for account_id in ("acc_a", "acc_b", "acc_c"):
        AccountStore().create(
            {"id": account_id, "name": account_id, "type": "cash", "currency": "SGD"}
        )
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def listed(client) -> list[str]:
    return [a["id"] for a in client.get("/api/accounts").json()]


def test_untouched_book_reads_the_defaults_and_keeps_its_order(client):
    assert client.get(URL).json() == {"sort": "order", "group_by_institution": True, "order": []}
    assert listed(client) == ["acc_a", "acc_b", "acc_c"]


def test_a_saved_order_is_the_order_accounts_come_back_in(client):
    saved = client.put(URL, json={"order": ["acc_c", "acc_a", "acc_b"]})
    assert saved.status_code == 200
    assert listed(client) == ["acc_c", "acc_a", "acc_b"]


def test_an_account_the_order_does_not_name_comes_last(client):
    client.put(URL, json={"order": ["acc_c"]})
    assert listed(client) == ["acc_c", "acc_a", "acc_b"]


def test_a_partial_order_keeps_the_unnamed_accounts_relative_order(client):
    client.put(URL, json={"order": ["acc_c", "acc_b", "acc_a"]})
    client.put(URL, json={"order": ["acc_a"]})
    assert client.get(URL).json()["order"] == ["acc_a", "acc_c", "acc_b"]


def test_deleted_and_repeated_ids_are_dropped_not_refused(client):
    r = client.put(URL, json={"order": ["acc_b", "acc_gone", "acc_b", "acc_a"]})
    assert r.status_code == 200
    assert r.json()["order"] == ["acc_b", "acc_a"]


def test_sorting_never_loses_the_custom_order(client):
    client.put(URL, json={"order": ["acc_c", "acc_a", "acc_b"]})
    client.put(URL, json={"sort": "name"})
    assert listed(client) == ["acc_a", "acc_b", "acc_c"]
    assert client.get(URL).json()["order"] == ["acc_c", "acc_a", "acc_b"]
    client.put(URL, json={"sort": "order"})
    assert listed(client) == ["acc_c", "acc_a", "acc_b"]


def test_each_field_saves_alone(client):
    client.put(URL, json={"group_by_institution": False})
    client.put(URL, json={"sort": "balance"})
    assert client.get(URL).json() == {
        "sort": "balance",
        "group_by_institution": False,
        "order": [],
    }


@pytest.mark.parametrize("body", [{"sort": "colour"}, {"order": "acc_a"}, {"order": [1]}])
def test_a_bad_value_is_refused_and_stores_nothing(client, body):
    assert client.put(URL, json=body).status_code == 422
    assert client.get(URL).json()["sort"] == "order"


def test_name_ignores_case_and_accents(db_isolated):
    svc.update_arrangement(sort="name")
    rows = [{"id": i, "name": n} for i, n in (("1", "zeta"), ("2", "Épargne"), ("3", "alpha"))]
    assert [r["name"] for r in svc.arrange(rows)] == ["alpha", "Épargne", "zeta"]


def test_balance_is_largest_first_and_a_debt_counts_by_its_size(db_isolated):
    svc.update_arrangement(sort="balance")
    rows = [
        {"id": "small", "name": "a", "balance_base": 10.0},
        {"id": "debt", "name": "b", "balance_base": -900.0},
        {"id": "big", "name": "c", "balance_base": 500.0},
        {"id": "unknown", "name": "d", "balance_base": None},
    ]
    assert [r["id"] for r in svc.arrange(rows)] == ["debt", "big", "small", "unknown"]


def test_it_travels_in_the_export(client):
    client.put(URL, json={"order": ["acc_b", "acc_a"], "sort": "name"})
    bridge = BRIDGED["account_arrangement.json"]
    with get_engine().connect() as conn:
        doc = json.loads(json.dumps(bridge.export_fn(conn)))
    assert doc["order"] == ["acc_b", "acc_a"] and doc["sort"] == "name"
