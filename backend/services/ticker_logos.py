"""Ticker logos — one small image per instrument, fetched from our own host on first use.

The browser and the phone only ever ask THIS server (the page's CSP allows no other image
origin); the server reads the file from our logo host through ``logo_host`` (fetched once and
kept, or from the whole set kept on this server). ADR
``2026-12-15-ticker-logos-are-fetched-one-at-a-time-from-our-own-host``.

The company set is keyed by bare US ticker, so a symbol alone is not an identity: ``logo_key``
uses it only for a US listing. A fund or a share listed elsewhere is asked for by its exact Yahoo
symbol (``listings/PHAU.L``), where only artwork we added ourselves lives. No logo: the ticker
on a colour (the web's ``TickerLogo``, the phone's ``TickerBadge``).
"""

from __future__ import annotations

import re
from typing import Literal

from backend.db.instrument_store import InstrumentStore
from backend.services import logo_host

Theme = Literal["light", "dark"]

# Yahoo writes a US listing bare ("AAPL", "BRK-B") and every other exchange with a suffix
# ("AZN.L"), so a dot means the set's logo may belong to a different company.
_US_TICKER_RE = re.compile(r"[A-Z]{1,5}(-[A-Z]{1,2})?")
_LISTING_RE = re.compile(r"[A-Z0-9]{1,12}([.-][A-Z0-9]{1,6}){0,2}")
_COIN_RE = re.compile(r"[A-Z0-9]{2,12}")
_FUND_WRAPPERS = {"etf", "etc", "etp"}

enabled = logo_host.enabled
set_enabled = logo_host.set_enabled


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
    if not logo_host.enabled():
        return None
    instrument = InstrumentStore().find_by_id(instrument_id)
    if not instrument:
        return None
    key = logo_key(instrument)
    if key is None:
        return None
    kind, name = key
    return logo_host.get_file(f"{theme}/{kind}/{name}.webp")
