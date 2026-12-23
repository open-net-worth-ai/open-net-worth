"""Investments / Intel errors a screen shows carry ``detail_i18n`` beside their English
``detail`` (backend/api/error_i18n.py) — one route per way an error reaches the response:
a domain error behind a router's ``str(exc)``, a ``ui_error`` literal, and a choke's
``{"error", "error_ui"}`` result."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api import alerts, equity, error_i18n, lots, options, portfolio, watchlist


@pytest.fixture
def client(db_isolated, fx_rates):
    app = FastAPI()
    error_i18n.install(app)
    for module in (alerts, equity, lots, options, portfolio, watchlist):
        app.include_router(module.router)
    return TestClient(app)


def _key(response) -> str:
    return response.json()["detail_i18n"]["key"]


def test_a_choke_result_carries_its_interface_text(client):
    r = client.delete("/api/lots/lot_missing")
    assert r.status_code == 404
    assert r.json()["detail"] == "lot not found"
    assert _key(r) == "investments.error.lotNotFound"


def test_a_ui_error_literal_carries_its_interface_text(client):
    r = client.delete("/api/positions/pos_missing")
    assert r.status_code == 404
    assert _key(r) == "investments.error.positionNotFoundCap"


def test_an_option_refusal_carries_its_interface_text(client):
    r = client.patch("/api/options/opt_missing", json={"type": "close"})
    assert r.status_code == 400
    assert _key(r) == "investments.error.contractNotFound"


def test_a_wrapped_domain_error_carries_its_interface_text(client):
    r = client.patch("/api/alerts/alert_missing", json={"value": 10})
    assert r.status_code == 404
    assert _key(r) == "intel.error.alertNotFound"
    assert r.json()["detail_i18n"]["vars"] == {"id": "'alert_missing'"}


def test_a_store_error_behind_a_router_carries_its_interface_text(client):
    r = client.delete("/api/watchlists/wl_missing")
    assert r.status_code == 404
    assert _key(r) == "intel.error.watchlistNotFound"


def test_an_equity_domain_error_carries_its_interface_text(client):
    r = client.post(
        "/api/equity/grants/grant_missing/tranches/tr_1/vest",
        json={"fmv_per_unit": 10, "fmv_currency": "USD"},
    )
    assert r.status_code == 404
    assert _key(r) == "equity.error.grantNotFound"
