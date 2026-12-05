"""
Period-returns read API (P2-INV3 + sys-risk-metrics-engine).

A THIN router over services.returns (and services.risk_metrics) — it validates the period
enum and shapes the response; every figure (the TWR chain-link, the XIRR root-find, the
period $ gain, FX normalization, the data-quality gate, and all risk math) is computed in
the services layer, never here. Respects the dependency rule: imports only services
(api -> services), no store / no FX math directly.

Routes:
    GET /api/returns?period={7D|1M|3M|6M|YTD|1Y|3Y|5Y|ALL}[&benchmark=<roster key|id|symbol>][&risk=true]
        [&band={equity|crypto|commodity|all_assets}][&date_from=YYYY-MM-DD[&date_to=YYYY-MM-DD]]
        `date_from` (the first day covered; the baseline is the close of the day before) asks
        for an exact window instead of `period` ("since 15 Nov"); `date_to` defaults to today.
        A malformed or reversed window → 422.
        Returns the period-returns payload. With `risk=true`, attaches a `risk` block from
        risk_metrics.portfolio_risk(period, benchmark). Existing callers (no `risk` param)
        are byte-for-byte unaffected — the `risk` key is simply absent.

    GET /api/returns/benchmarks
        Returns the curated benchmark roster (server-authoritative list of {key, label,
        symbol} entries). The FE renders the picker from this — never a hard-coded duplicate.

A bad period → 422 (FastAPI enum validation). Empty data → 200 with twr/mwr/risk null
(never 500), mirroring /api/networth/history. An unresolvable or insufficient benchmark
yields comparison=null / risk.benchmark.resolved=false — never a fabricated number.
"""

from __future__ import annotations

from enum import Enum
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.core.errors import OpenNetWorthError, to_http_status
from backend.services import returns as returns_service
from backend.services import risk_metrics

router = APIRouter()


class Period(str, Enum):
    D7 = "7D"
    M1 = "1M"
    M3 = "3M"
    M6 = "6M"
    YTD = "YTD"
    Y1 = "1Y"
    Y3 = "3Y"
    Y5 = "5Y"
    ALL = "ALL"


class Band(str, Enum):
    """One asset type of the book (``services.returns._MARKET_BANDS``), or ``all_assets``: the
    book plus every owned asset."""

    EQUITY = "equity"
    CRYPTO = "crypto"
    COMMODITY = "commodity"
    ALL_ASSETS = "all_assets"


@router.get("/api/returns/benchmarks")
def get_benchmarks():
    """The curated benchmark roster — server-authoritative so the FE never hard-codes it.

    Returns [{key, label, symbol}] in display order, including the empty-key 'none' option.
    """
    return {"benchmarks": risk_metrics.benchmark_roster()}


class PrepareBenchmarkBody(BaseModel):
    instrument_id: str = Field(..., min_length=1)


@router.post("/api/returns/benchmarks/prepare")
def prepare_benchmark(body: PrepareBenchmarkBody):
    """Get a ticker picked from the market search ready to be the benchmark (its price history
    is fetched now). Returns its picker entry; saving it is `PUT /api/profile`."""
    from backend.services.benchmark_seed import prepare_custom_benchmark

    try:
        return prepare_custom_benchmark(body.instrument_id)
    except OpenNetWorthError as exc:
        raise HTTPException(to_http_status(exc), exc.message or str(exc)) from exc


@router.get("/api/returns")
def get_returns(
    period: Period = Period.Y1,
    benchmark: Optional[str] = None,
    risk: bool = False,
    band: Optional[Band] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
):
    """Whole-investment-book TWR + MWR/XIRR + period $ gain over the window.

    twr/mwr are null when data_quality.sufficient is false — never a fabricated return.
    Pass `benchmark` (roster key, instrument id, or symbol) to add a `comparison` block.
    Pass `risk=true` to attach a `risk` block with the four risk-adjusted metrics.

    The benchmark param accepts a roster key ("SPY"), an instrument id, or a raw symbol —
    the router maps a roster key through BENCHMARK_ROSTER before handing it to the resolver
    so the FE can send the friendly key while legacy callers still pass an id/symbol.
    """
    # Roster-key alias: if the benchmark param is a roster key, resolve to symbol first.
    resolved_benchmark: str | None = benchmark
    if benchmark and benchmark in risk_metrics.BENCHMARK_ROSTER:
        resolved_benchmark = risk_metrics.BENCHMARK_ROSTER[benchmark] or None

    # Only an explicit window is forwarded, so a period-only call is exactly what it was.
    window = {k: v for k, v in (("date_from", date_from), ("date_to", date_to)) if v}
    try:
        out = returns_service.portfolio_returns_with_benchmark(
            period.value, benchmark=resolved_benchmark, band=band.value if band else None, **window
        )
    except OpenNetWorthError as exc:
        raise HTTPException(to_http_status(exc), exc.message or str(exc)) from exc

    if risk:
        try:
            out["risk"] = risk_metrics.portfolio_risk(period.value, benchmark=benchmark)
        except Exception:
            out["risk"] = None

    return out
