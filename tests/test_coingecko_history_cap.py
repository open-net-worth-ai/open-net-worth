"""A free or Demo CoinGecko plan refuses history past 365 days (error 10012, sent as a 401), so the
whole 5Y backfill used to fetch nothing. The `days` sent must fit the configured plan."""

from __future__ import annotations

import pytest

from backend.db.market_data_config_store import MarketDataConfigStore
from backend.services import coingecko_client
from backend.services import prices as prices_mod


@pytest.fixture
def sent_days(monkeypatch):
    calls: list[object] = []

    def fake_get_json(path, params, **_kwargs):
        calls.append(params["days"])
        return {"prices": [[1_700_000_000_000, 100.0]]}

    monkeypatch.setattr(coingecko_client, "get_json", fake_get_json)
    return calls


@pytest.mark.parametrize(
    "config", [{}, {"coingecko_api_key": "k", "coingecko_api_key_tier": "demo"}]
)
@pytest.mark.parametrize("timeframe", ["5Y", "MAX"])
def test_free_and_demo_plans_ask_for_at_most_365_days(db_isolated, sent_days, config, timeframe):
    if config:
        MarketDataConfigStore().update(config)
    prices_mod._cg_history("acme-coin", timeframe, ohlcv=False)
    assert sent_days == [365]


def test_short_windows_are_unchanged_on_a_free_plan(db_isolated, sent_days):
    prices_mod._cg_history("acme-coin", "1M", ohlcv=False)
    assert sent_days == [30]


def test_pro_plan_keeps_the_full_window(db_isolated, sent_days):
    MarketDataConfigStore().update({"coingecko_api_key": "k", "coingecko_api_key_tier": "pro"})
    prices_mod._cg_history("acme-coin", "5Y", ohlcv=False)
    prices_mod._cg_history("acme-coin", "MAX", ohlcv=False)
    assert sent_days == [1825, "max"]


def test_pro_tier_without_a_key_is_still_capped(db_isolated, sent_days):
    MarketDataConfigStore().update({"coingecko_api_key_tier": "pro"})
    prices_mod._cg_history("acme-coin", "5Y", ohlcv=False)
    assert sent_days == [365]
