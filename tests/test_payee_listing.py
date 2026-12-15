"""GET /api/payees?sort=… answers one ordered page and the A–Z index of everything that matches.

The phone used to download every payee to sort the list and draw its letter index."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api.payees import router
from backend.services import payee_listing, payee_registry

NAMES = ["bravo Foods", "Acme", "Álamo Café", "Điện Máy", "Delta", "7 Seas", "acorn"]


@pytest.fixture
def client(db_isolated, monkeypatch):
    ids = {n: payee_registry.create_payee(n)["id"] for n in NAMES}
    usage = {ids["Delta"]: (9, "2026-06-01"), ids["Acme"]: (4, "2026-05-01")}
    monkeypatch.setattr(
        "backend.db.transaction_store.TransactionStore.payee_usage", lambda self: usage
    )
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def _names(body: dict) -> list[str]:
    return [p["name"] for p in body["payees"]]


def test_name_order_ignores_case_and_accents_and_puts_non_letters_last(client):
    body = client.get("/api/payees", params={"sort": "name"}).json()
    assert _names(body) == [
        "Acme",
        "acorn",
        "Álamo Café",
        "bravo Foods",
        "Delta",
        "Điện Máy",
        "7 Seas",
    ]
    assert body["letters"] == [
        {"letter": "A", "offset": 0, "count": 3},
        {"letter": "B", "offset": 3, "count": 1},
        {"letter": "D", "offset": 4, "count": 2},
        {"letter": "#", "offset": 6, "count": 1},
    ]


def test_a_page_carries_the_whole_index_and_says_there_is_more(client):
    body = client.get("/api/payees", params={"sort": "name", "offset": 4, "limit": 2}).json()
    assert _names(body) == ["Delta", "Điện Máy"]
    assert (body["count"], body["total"], body["has_more"]) == (2, 7, True)
    assert [x["letter"] for x in body["letters"]] == ["A", "B", "D", "#"]
    last = client.get("/api/payees", params={"sort": "name", "offset": 6, "limit": 2}).json()
    assert last["has_more"] is False


def test_most_used_first_then_by_name_with_no_index(client):
    body = client.get("/api/payees", params={"sort": "used", "limit": 3}).json()
    assert _names(body) == ["Delta", "Acme", "acorn"]
    assert body["payees"][0]["txn_count"] == 9
    assert body["letters"] == []


def test_search_matches_names_and_bank_texts_without_accents(client):
    payee_registry.add_alias(payee_registry.create_payee("Corner Kiosk")["id"], "ALAMO ST 12")
    body = client.get("/api/payees", params={"sort": "name", "q": " Alamo "}).json()
    assert _names(body) == ["Álamo Café", "Corner Kiosk"]
    assert [x["letter"] for x in body["letters"]] == ["A", "C"], "the index covers the match only"


def test_hidden_and_uncategorized_narrow_the_list(client):
    rows = {p["name"]: p["id"] for p in client.get("/api/payees").json()["payees"]}
    client.patch(f"/api/payees/{rows['Acme']}", json={"hidden": True})
    shown = client.get("/api/payees", params={"sort": "name", "hidden": False}).json()
    assert "Acme" not in _names(shown) and shown["total"] == 6
    hidden = client.get("/api/payees", params={"sort": "name", "hidden": True}).json()
    assert _names(hidden) == ["Acme"]


def test_uncategorized_means_no_default_spending_category(monkeypatch):
    def row(i: str, cats: dict) -> dict:
        return {"id": i, "name": i, "aliases": [], "hidden": False, "default_categories": cats,
                "txn_count": 0}  # fmt: skip

    rows = [row("a", {"expense": "cat_x"}), row("b", {"income": "cat_y"}), row("c", {})]
    monkeypatch.setattr(payee_registry, "list_registry", lambda *, with_usage=False: rows)
    assert _names(payee_listing.page(uncategorized=True)) == ["b", "c"]


def test_an_unknown_sort_is_refused_and_the_plain_list_is_unchanged(client):
    assert client.get("/api/payees", params={"sort": "age"}).status_code == 422
    plain = client.get("/api/payees").json()
    assert set(plain) == {"payees", "count"} and plain["count"] == len(NAMES)
