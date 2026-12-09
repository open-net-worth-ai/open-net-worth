"""The Equity screens' grant and vest figures, worked out on the server (equity_previews)."""

from __future__ import annotations

from backend.services import equity_previews as ep


def test_vested_pct_is_a_whole_percent_and_zero_without_units():
    assert ep.vested_pct(100, 400) == 25
    assert ep.vested_pct(1, 3) == 33
    assert ep.vested_pct(5, 0) == 0


def _grant(**kw):
    return {"grant_price_per_unit": 20.0, "currency": "USD", "unvested_units": 300, **kw}


def _inst(**kw):
    return {"price_source_id": "ACME", "quote_currency": "USD", "quote_per_unit": 1.0, **kw}


def test_since_grant_compares_the_live_price_to_the_grant_price():
    out = ep.since_grant(_grant(), _inst(), {"ACME": 25.0})
    assert out == {"current_price": 25.0, "current_price_currency": "USD", "since_grant_pct": 25.0}


def test_since_grant_applies_the_quote_factor():
    out = ep.since_grant(
        _grant(currency="GBP"), _inst(quote_currency="GBP", quote_per_unit=0.01), {"ACME": 1800}
    )
    assert out["current_price"] == 18.0
    assert out["since_grant_pct"] == -10.0


def test_since_grant_is_none_when_it_would_mislead():
    prices = {"ACME": 25.0}
    assert ep.since_grant(_grant(grant_price_per_unit=None), _inst(), prices) is None
    assert ep.since_grant(_grant(unvested_units=0), _inst(), prices) is None
    assert ep.since_grant(_grant(), _inst(), {}) is None
    assert ep.since_grant(_grant(currency="SGD"), _inst(), prices) is None


def test_vest_gross_gain_is_units_times_fmv_less_price_paid():
    assert ep.vest_gross_gain(100, 25.5, 0) == 2550.0
    assert ep.vest_gross_gain(100, 25.5, 30) == -450.0
    assert ep.vest_gross_gain(-3, 10, 0) == 0.0


def test_vest_preview_route():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from backend.api.equity import router

    app = FastAPI()
    app.include_router(router)
    r = TestClient(app).get(
        "/api/equity/vest-preview",
        params={"units": 40, "fmv_per_unit": 12.5, "price_paid_per_unit": 2},
    )
    assert r.status_code == 200
    assert r.json() == {"gross_gain": 420.0}
