"""Ticker logos — one small image per instrument, fetched from our own host on first use.

The browser and the phone only ever ask THIS server (the page's CSP allows no other image
origin). The first time an instrument's logo is wanted, the server fetches that one file from
``_BASE_URL`` and keeps it: a logo barely changes, so a stored one is never re-fetched, and a
new set is published under a new version path. Nothing is fetched while the owner's switch is
off (ADR ``2026-12-15-ticker-logos-are-fetched-one-at-a-time-from-our-own-host``).

The company set is keyed by bare US ticker, so a symbol alone is not an identity: ``logo_key``
uses it only for a US listing. A fund or a share listed elsewhere is asked for by its exact Yahoo
symbol (``listings/PHAU.L``), where only artwork we added ourselves lives. No logo: the ticker
on a colour (the web's ``TickerLogo``, the phone's ``TickerBadge``).
"""

from __future__ import annotations

import logging
import re
import threading
import time
import urllib.error
from typing import Literal

from backend.core.io import atomic_write_bytes
from backend.core.net_guard import UnsafeUrlError
from backend.core.paths import TICKER_LOGOS_DIR
from backend.core.pinned_http import PinnedFetchError, pinned_urlopen
from backend.db.app_config_store import COMPANY_LOGOS_FLAG, AppConfigStore
from backend.db.instrument_store import InstrumentStore

_log = logging.getLogger(__name__)

_VERSION = "v2"
_BASE_URL = f"https://logos.opennetworth.ai/{_VERSION}"
_DIR = TICKER_LOGOS_DIR / _VERSION
_TIMEOUT = 4.0
Theme = Literal["light", "dark"]
_MAX_BYTES = 64 * 1024
_MISS_TTL = 24 * 3600  # a ticker with no logo is asked about again after a day
_COOLDOWN = 10 * 60  # after the host fails, stop asking for anything for this long

# Yahoo writes a US listing bare ("AAPL", "BRK-B") and every other exchange with a suffix
# ("AZN.L"), so a dot means the set's logo may belong to a different company.
_US_TICKER_RE = re.compile(r"[A-Z]{1,5}(-[A-Z]{1,2})?")
_LISTING_RE = re.compile(r"[A-Z0-9]{1,12}([.-][A-Z0-9]{1,6}){0,2}")
_COIN_RE = re.compile(r"[A-Z0-9]{2,12}")
_FUND_WRAPPERS = {"etf", "etc", "etp"}

_fetch_slots = threading.BoundedSemaphore(4)
_retry_after = 0.0


def enabled() -> bool:
    return AppConfigStore().get_flag(COMPANY_LOGOS_FLAG, default=True)


def set_enabled(value: bool) -> bool:
    return AppConfigStore().set_flag(COMPANY_LOGOS_FLAG, value)


def logo_key(instrument: dict) -> tuple[str, str] | None:
    """``("stocks", "BRKB")``, ``("crypto", "BTC")`` or ``("listings", "PHAU.L")``; None when no
    logo can be trusted."""
    asset_class = instrument.get("asset_class")
    is_fund = str(instrument.get("asset_subclass") or "").lower() in _FUND_WRAPPERS
    if asset_class == "crypto" and not is_fund:
        symbol = str(instrument.get("symbol") or "").upper().removesuffix("-USD")
        return ("crypto", symbol) if _COIN_RE.fullmatch(symbol) else None
    if instrument.get("price_source") != "yahoo":
        return None
    ticker = str(instrument.get("price_source_id") or "").upper()
    is_us = instrument.get("quote_currency") == "USD" and _US_TICKER_RE.fullmatch(ticker)
    if asset_class == "equity" and not is_fund and is_us:
        return "stocks", ticker.replace("-", "")
    return ("listings", ticker) if _LISTING_RE.fullmatch(ticker) else None


def get_logo(instrument_id: str, theme: Theme = "light") -> bytes | None:
    """The instrument's logo (WebP) for a light or dark screen; None without one or when off."""
    if not enabled():
        return None
    instrument = InstrumentStore().find_by_id(instrument_id)
    if not instrument:
        return None
    key = logo_key(instrument)
    if key is None:
        return None
    kind, name = key
    path = _DIR / theme / kind / f"{name}.webp"
    if path.exists():
        return path.read_bytes()
    miss = path.with_suffix(".miss")
    if _is_fresh_miss(miss):
        return None
    with _fetch_slots:
        if path.exists():
            return path.read_bytes()
        if time.monotonic() < _retry_after:
            return None
        return _fetch_and_store(f"{_BASE_URL}/{theme}/{kind}/{name}.webp", path, miss)


def _is_fresh_miss(miss) -> bool:
    try:
        return time.time() - miss.stat().st_mtime < _MISS_TTL
    except FileNotFoundError:
        return False


def _fetch_and_store(url: str, path, miss) -> bytes | None:
    global _retry_after
    try:
        with pinned_urlopen(
            url, headers={"User-Agent": "OpenNetWorth/1.0 (logos)"}, timeout=_TIMEOUT
        ) as resp:
            body = resp.read(_MAX_BYTES + 1)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            atomic_write_bytes(miss, b"")
            return None
        _retry_after = time.monotonic() + _COOLDOWN
        _log.info("ticker logo host answered %s; pausing logo fetches", exc.code)
        return None
    except (UnsafeUrlError, PinnedFetchError, OSError) as exc:
        _retry_after = time.monotonic() + _COOLDOWN
        _log.info("ticker logo host unreachable (%s); pausing logo fetches", type(exc).__name__)
        return None
    if len(body) > _MAX_BYTES or body[:4] != b"RIFF" or body[8:12] != b"WEBP":
        _log.warning("ticker logo host sent something that is not a small WebP image")
        atomic_write_bytes(miss, b"")
        return None
    atomic_write_bytes(path, body)
    return body
