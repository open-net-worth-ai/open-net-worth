"""Ticker logos (services/ticker_logos.py, api/ticker_logos.py). The logo host is stubbed.

Covers which instruments may have a logo, fetch-once caching, the remembered miss, the pause
after a host failure, rejecting anything that is not a small WebP, and the owner's switch.
"""

from __future__ import annotations

import io
import os
import time
import urllib.error

import pytest
from fastapi.testclient import TestClient

from backend.db.instrument_store import InstrumentStore
from backend.main import app
from backend.services import logo_host
from backend.services import ticker_logos as logos

_WEBP = b"RIFF\x10\x00\x00\x00WEBPVP8 " + b"\x00" * 16


def _stock(**over) -> dict:
    return {
        "symbol": "ACME",
        "name": "Acme Inc",
        "asset_class": "equity",
        "price_source": "yahoo",
        "price_source_id": "ACME",
        "quote_currency": "USD",
        **over,
    }


@pytest.fixture
def host(tmp_path, monkeypatch):
    """A stub logo host: ``host.answer`` is the body or exception, ``host.urls`` the requests."""

    class Host:
        answer: bytes | Exception = _WEBP
        urls: list[str] = []

        def open(self, url, **_):
            self.urls.append(url)
            if isinstance(self.answer, Exception):
                raise self.answer
            return io.BytesIO(self.answer)

    stub = Host()
    stub.urls = []
    monkeypatch.setattr(logo_host, "_DIR", tmp_path / "logos")
    monkeypatch.setattr(logo_host, "_PACK_ROOT", tmp_path / "pack")
    monkeypatch.setattr(logo_host, "_PACK_DIR", tmp_path / "pack" / "v2")
    monkeypatch.setattr(logo_host, "_retry_after", 0.0)
    monkeypatch.setattr(logo_host, "pinned_urlopen", stub.open)
    return stub


def _http_error(code: int) -> urllib.error.HTTPError:
    return urllib.error.HTTPError("https://logos.example", code, "x", {}, None)


@pytest.mark.parametrize(
    ("instrument", "key"),
    [
        (_stock(), ("stocks", "ACME")),
        (_stock(price_source_id="ACM-B"), ("stocks", "ACMB")),
        (_stock(price_source_id="ACME.L", quote_currency="USD"), ("listings", "ACME.L")),
        (_stock(quote_currency="GBP"), ("listings", "ACME")),
        (_stock(asset_subclass="etf"), ("listings", "ACME")),
        (_stock(price_source="manual"), None),
        (_stock(price_source_id="../../x"), None),
        (_stock(asset_class="commodity", price_source_id="ACMG.L"), ("listings", "ACMG.L")),
        (_stock(price_source_id="AC=F"), None),
        (_stock(price_source_id="^ACME"), None),
        ({"asset_class": "crypto", "symbol": "btc"}, ("crypto", "BTC")),
        ({"asset_class": "crypto", "symbol": "BTC-USD"}, ("crypto", "BTC")),
        ({"asset_class": "crypto", "symbol": "../X"}, None),
        ({"asset_class": "crypto", "symbol": "ACMB", "asset_subclass": "etf"}, None),
    ],
)
def test_logo_key_uses_the_company_set_only_for_us_listings(instrument, key):
    assert logos.logo_key(instrument) == key


def test_a_logo_is_fetched_once_and_then_served_from_disk(host):
    instrument = InstrumentStore().create(_stock())
    client = TestClient(app)
    for _ in range(2):
        r = client.get(f"/api/instruments/{instrument['id']}/logo")
        assert r.status_code == 200
        assert r.content == _WEBP
        assert r.headers["content-type"] == "image/webp"
        assert "max-age=2592000" in r.headers["cache-control"]
    assert host.urls == ["https://logos.opennetworth.ai/v2/light/stocks/ACME.webp"]


def test_each_theme_has_its_own_logo(host):
    instrument = InstrumentStore().create(_stock())
    client = TestClient(app)
    url = f"/api/instruments/{instrument['id']}/logo"
    assert client.get(url, params={"theme": "dark"}).status_code == 200
    assert client.get(url, params={"theme": "light"}).status_code == 200
    assert client.get(url, params={"theme": "../x"}).status_code == 422
    assert host.urls == [
        f"https://logos.opennetworth.ai/v2/{theme}/stocks/ACME.webp" for theme in ("dark", "light")
    ]


def test_a_missing_logo_is_remembered_then_asked_about_again(host):
    instrument = InstrumentStore().create(_stock())
    host.answer = _http_error(404)
    assert logos.get_logo(instrument["id"]) is None
    assert logos.get_logo(instrument["id"]) is None
    assert len(host.urls) == 1
    old = time.time() - logo_host._MISS_TTL - 1
    os.utime(logo_host._DIR / "light" / "stocks" / "ACME.miss", (old, old))
    host.answer = _WEBP
    assert logos.get_logo(instrument["id"]) == _WEBP


@pytest.mark.parametrize("failure", [_http_error(503), TimeoutError(), OSError("down")])
def test_a_failing_host_pauses_every_fetch_and_marks_nothing_missing(host, failure, monkeypatch):
    first = InstrumentStore().create(_stock())
    second = InstrumentStore().create(_stock(symbol="BETA", price_source_id="BETA"))
    host.answer = failure
    assert logos.get_logo(first["id"]) is None
    assert logos.get_logo(second["id"]) is None
    assert len(host.urls) == 1
    monkeypatch.setattr(logo_host, "_retry_after", 0.0)
    host.answer = _WEBP
    assert logos.get_logo(first["id"]) == _WEBP


@pytest.mark.parametrize("body", [b"<html>nope</html>", _WEBP + b"\x00" * logo_host._MAX_BYTES])
def test_anything_but_a_small_webp_is_refused(host, body):
    instrument = InstrumentStore().create(_stock())
    host.answer = body
    assert logos.get_logo(instrument["id"]) is None


def test_logos_are_on_by_default_and_off_means_no_request(host):
    instrument = InstrumentStore().create(_stock())
    client = TestClient(app)
    assert client.get("/api/config/company-logos").json() == {"enabled": True}
    assert client.put("/api/config/company-logos", json={"enabled": False}).json() == {
        "enabled": False
    }
    assert client.get(f"/api/instruments/{instrument['id']}/logo").status_code == 404
    assert host.urls == []


def test_an_unknown_instrument_has_no_logo(host):
    assert TestClient(app).get("/api/instruments/nope/logo").status_code == 404
    assert host.urls == []
