"""
risk_metrics — risk-adjusted metrics engine (Investments redesign, sys-risk-metrics-engine).

Turns the daily total-return series into the four headline risk numbers:
  Volatility · Beta vs SPY · Sharpe · Max drawdown
plus a curated canonical-benchmark roster and a deterministic plain-English summary.

No LLM, no store, no migration. Pure computed-not-stored read feature — same posture as
returns.py and networth_history.py. All monetary math was already done upstream; this engine
consumes dimensionless fractions only.

Layering: services → db → core (no api/ai import). Sibling imports (returns, daily_total_value,
portfolio_history) are lazy-imported inside functions to avoid cycles.

RFC: docs/rfc/investments/sys-risk-metrics-engine.md

── Annualization factor ────────────────────────────────────────────────────────────────────
The series produced by daily_total_value (and the portfolio_history fallback) is carry-forward
filled: one point per CALENDAR DAY, not per trading day. Therefore the correct annualization
factor is √365, not the equity-convention √252. Using √252 on a calendar-day series would
under-annualize volatility by √(365/252) ≈ 1.20×. ANNUALIZATION_FACTOR = 365.

Resolved open question from RFC §Open Questions: "√252 vs √365 — depends on series grain."
Decision: √365 (calendar grain). See RFC §Implementation Notes.

── Statistical convention ──────────────────────────────────────────────────────────────────
`volatility_annualized` uses SAMPLE standard deviation (÷(n−1)), the standard convention for
return vol estimation from a finite sample. On short windows (e.g. 7-day / 6 observations)
the population estimator (÷n) understates vol by ~10–20%. Beta (cov/var) is unaffected: the
(n−1) factor cancels in both numerator and denominator.
"""

from __future__ import annotations

import logging
import math
from datetime import date

from backend.core.ui_text import ui_msg
from backend.core.user_time import user_today

_log = logging.getLogger(__name__)

# ── Module constants (single sources of truth, RFC §Schema) ─────────────────────────

RISK_FREE_RATE: float = 0.035  # Sharpe rf; candidate for profile.json later
ANNUALIZATION_FACTOR: int = 365  # calendar-day grain — matches the carry-forward-filled
# series from daily_total_value (one point per cal-day)
MIN_VALUE_POINTS: int = 2  # mirrors returns.MIN_VALUE_POINTS
CANONICAL_BETA_SYMBOL: str = "SPY"  # Beta is always vs this, never the visual benchmark

# Roster key → resolvable instrument symbol. Server-authoritative — the FE renders from
# GET /api/returns/benchmarks so the label list is never hard-coded in two places.
BENCHMARK_ROSTER: dict[str, str] = {
    "SPY": "SPY",  # S&P 500 — market anchor and canonical Beta denominator
    "QQQ": "QQQ",  # Nasdaq-100
    "VWRA": "VWRA",  # Vanguard FTSE All-World (acc)
    "ACWI": "ACWI",  # MSCI All-Country World
    "EUNL": "EUNL",  # MSCI World, the EUR (Xetra) listing
    "EXS1": "EXS1",  # DAX
    "EXW1": "EXW1",  # EURO STOXX 50
    "EXSA": "EXSA",  # STOXX Europe 600
    "1321": "1321",  # Nikkei 225 (Tokyo listing)
    "EWJ": "EWJ",  # MSCI Japan
    "EEM": "EEM",  # MSCI Emerging Markets
    "BTC": "BTC",  # crypto-beta reference
    # "" (none) → no visual benchmark; Beta still computed vs the canonical SPY anchor
}

# Which heading each roster entry sits under in the picker, in picker order.
_ROSTER_GROUPS: dict[str, tuple[str, ...]] = {
    "US": ("SPY", "QQQ"),
    "World": ("VWRA", "ACWI", "EUNL"),
    "Europe": ("EXS1", "EXW1", "EXSA"),
    "Asia & emerging": ("1321", "EWJ", "EEM"),
    "Crypto": ("BTC",),
}


_GROUP_KEYS = {
    "US": "us",
    "World": "world",
    "Europe": "europe",
    "Asia & emerging": "asia",
    "Crypto": "crypto",
}


def benchmark_instrument(key: str) -> dict | None:
    """The instrument a benchmark key names: a roster key, or any ticker symbol the app has an
    instrument for (a benchmark the owner typed in). None when nothing prices it."""
    from backend.db.instrument_store import InstrumentStore
    from backend.services.benchmark_seed import roster_listing

    symbol = BENCHMARK_ROSTER.get(key, key) if key else ""
    if not symbol:
        return None
    store = InstrumentStore()
    listing = roster_listing(symbol)
    inst = (store.find_by_source(*listing) if listing else None) or store.find_by_symbol(symbol)
    return inst if inst and inst.get("price_source_id") else None


def is_benchmark_key(key: str | None) -> bool:
    """A value `preferred_benchmark` may hold: a roster key (or "" for none), or a ticker the app
    can price — the picker's search finds-or-creates its instrument before saving it."""
    if key is None or key in BENCHMARK_ROSTER or key == "":
        return True
    return benchmark_instrument(key) is not None


def preferred_benchmark(profile: dict | None = None) -> str:
    """The user's benchmark key (profile `preferred_benchmark`, set from the Performance picker):
    a roster key or a ticker they typed in — the ONE benchmark every "vs the market" figure uses.
    Falls back to SPY when the stored value no longer names anything the app can price."""
    if profile is None:
        from backend.services.profile import read_profile

        profile = read_profile()
    key = (profile or {}).get("preferred_benchmark") or "SPY"
    if BENCHMARK_ROSTER.get(key):
        return key
    return key if benchmark_instrument(key) else "SPY"


# Sharpe clamping band: prevents a near-zero vol denominator from producing an absurd ratio.
_SHARPE_CLAMP: float = 10.0

# Human labels for the benchmark roster (key → display label for GET /api/returns/benchmarks).
_ROSTER_LABELS: dict[str, str] = {
    "SPY": "SPY • S&P 500",
    "VWRA": "VWRA • Vanguard All-World",
    "QQQ": "QQQ • Nasdaq-100",
    "ACWI": "ACWI • MSCI All-Country World",
    "EUNL": "EUNL • MSCI World (EUR)",
    "EXS1": "EXS1 • DAX",
    "EXW1": "EXW1 • EURO STOXX 50",
    "EXSA": "EXSA • STOXX Europe 600",
    "1321": "1321 • Nikkei 225",
    "EWJ": "EWJ • MSCI Japan",
    "EEM": "EEM • MSCI Emerging Markets",
    "BTC": "BTC • Bitcoin",
    "": "No benchmark",
}


# ── Pure math helpers ──────────────────────────────────────────────────────────────


def daily_returns(
    series: list[dict],
    flows: list[tuple[str, float]],
) -> list[float]:
    """Per-day total-return fractions of a value series, cash-flows neutralized.

    Reuses returns._subperiod_return (the extracted shared helper) so this vector and the
    TWR chain can NEVER diverge — single code path, not two.

    series — [{date, value}] sorted ascending (same shape as returns.value_series output)
    flows  — [(iso_date, amount)] pocket-convention (deposit = negative amount)

    Returns a list of floats one shorter than `series` (no return on the first point).
    Sub-periods where the previous value ≤ 0 contribute 0.0 (no base → neutral, not None).
    """
    from backend.services.returns import _subperiod_return

    result: list[float] = []
    for i in range(1, len(series)):
        v_prev = float(series[i - 1]["value"])
        v_now = float(series[i]["value"])
        t0 = series[i - 1]["date"]
        t1 = series[i]["date"]
        net_added = -sum(amt for (d, amt) in flows if t0 < d <= t1)
        r = _subperiod_return(v_prev, v_now, net_added)
        result.append(r if r is not None else 0.0)
    return result


def volatility_annualized(
    daily: list[float],
    factor: int = ANNUALIZATION_FACTOR,
) -> float | None:
    """Annualized volatility: sample_stdev(daily) × √factor.

    Uses sample variance ÷(n−1) — the standard estimator for return series. On a 1-return
    window the sample variance is undefined, so we require at least MIN_VALUE_POINTS (2)
    return observations. Fewer returns → None (not 0.0, which would be a false "calm" signal).
    """
    n = len(daily)
    if n < MIN_VALUE_POINTS:
        return None
    mean = sum(daily) / n
    variance = sum((x - mean) ** 2 for x in daily) / (n - 1)
    sigma = math.sqrt(variance)
    return sigma * math.sqrt(factor)


def beta_vs(daily: list[float], anchor_daily: list[float]) -> float | None:
    """cov(daily, anchor_daily) / var(anchor_daily) over the ALIGNED window.

    The two vectors must already be date-aligned (same length, same dates). Alignment
    is performed by the caller (portfolio_risk) — here we just do the math.

    None when the aligned window is too short or var(anchor) == 0 (flat anchor series).
    """
    n = len(daily)
    if n < MIN_VALUE_POINTS or len(anchor_daily) != n:
        return None
    mean_p = sum(daily) / n
    mean_a = sum(anchor_daily) / n
    cov = sum((daily[i] - mean_p) * (anchor_daily[i] - mean_a) for i in range(n)) / n
    var_a = sum((anchor_daily[i] - mean_a) ** 2 for i in range(n)) / n
    if var_a == 0:
        return None
    return cov / var_a


def sharpe(
    annualized_return: float | None,
    annualized_vol: float | None,
    rf: float = RISK_FREE_RATE,
) -> float | None:
    """(annualized_return − rf) / annualized_vol, clamped to [-_SHARPE_CLAMP, _SHARPE_CLAMP].

    None when vol is None or effectively zero (< 1e-9).
    """
    if annualized_vol is None or annualized_vol < 1e-9:
        return None
    if annualized_return is None:
        return None
    raw = (annualized_return - rf) / annualized_vol
    return max(-_SHARPE_CLAMP, min(_SHARPE_CLAMP, raw))


def max_drawdown(cumulative_path: list[float]) -> float | None:
    """min_t (level_t / running_peak_t − 1) on the TR cumulative path (1-based levels).

    cumulative_path — list of tr_index values (e.g. 1.0, 1.05, 0.98, …); None values skipped.
    None on an empty/degenerate path or when fewer than MIN_VALUE_POINTS non-None levels.
    Always ≤ 0.
    """
    levels = [v for v in cumulative_path if v is not None]
    if len(levels) < MIN_VALUE_POINTS:
        return None
    peak = levels[0]
    mdd = 0.0
    for level in levels[1:]:
        if level > peak:
            peak = level
        if peak > 0:
            dd = level / peak - 1.0
            if dd < mdd:
                mdd = dd
    return mdd


def risk_summary_parts(
    vol: float | None,
    beta: float | None,
    sharpe_ratio: float | None,
    mdd: float | None,
    short_window: bool = False,
) -> list[tuple[str, dict]]:
    """The summary's phrases, each as (English, its `ui_msg` twin), in reading order."""
    parts: list[tuple[str, dict]] = []

    if sharpe_ratio is not None:
        if sharpe_ratio >= 2.0:
            word, key = "excellent return for the risk taken", "excellent"
        elif sharpe_ratio >= 1.0:
            word, key = "solid return for the risk taken", "solid"
        elif sharpe_ratio >= 0.0:
            word, key = "modest return for the risk taken", "modest"
        else:
            word, key = "return below the risk-free rate", "below"
        if short_window:
            word += " (short window)"
            key += "Short"
        parts.append((word, ui_msg(f"investments.riskSummary.sharpe.{key}")))

    if beta is not None:
        pct = abs(round((beta - 1.0) * 100))
        if beta > 1.05:
            parts.append(
                (
                    f"swings ~{pct}% more than the market",
                    ui_msg("investments.riskSummary.beta.more", pct=pct),
                )
            )
        elif beta < 0.95:
            parts.append(
                (
                    f"swings ~{pct}% less than the market",
                    ui_msg("investments.riskSummary.beta.less", pct=pct),
                )
            )
        else:
            parts.append(
                ("tracks the market closely", ui_msg("investments.riskSummary.beta.tracks"))
            )

    if mdd is not None:
        pct = round(abs(mdd) * 100)
        parts.append((f"worst dip ~−{pct}%", ui_msg("investments.riskSummary.dip", pct=pct)))

    if not parts and vol is not None:
        pct = round(vol * 100, 1)
        parts.append(
            (f"annualized volatility ~{pct}%", ui_msg("investments.riskSummary.vol", pct=pct))
        )
    return parts


def risk_summary(
    vol: float | None,
    beta: float | None,
    sharpe_ratio: float | None,
    mdd: float | None,
    short_window: bool = False,
) -> str | None:
    """Deterministic plain-English one-liner. The ONLY place risk phrasing lives.

    Returns None when all metrics are None (nothing to say). The `short_window` flag tags
    Sharpe as "(short window)" when the span < 360d (cumulative vs annualized basis mismatch).
    """
    parts = risk_summary_parts(vol, beta, sharpe_ratio, mdd, short_window)
    return " • ".join(en for en, _ in parts) if parts else None


# ── Benchmark roster (server-authoritative) ────────────────────────────────────────


def benchmark_roster() -> list[dict]:
    """The curated benchmark roster, grouped by region, then the empty-key 'none' option — and,
    first, the owner's own typed-in benchmark when they have one, so the picker can name it.

    Returned in display order so the FE can render the picker without sorting.
    """
    out: list[dict] = []
    current = preferred_benchmark()
    if current not in BENCHMARK_ROSTER:
        custom = custom_benchmark_entry(current)
        if custom:
            out.append(custom)
    for group, keys in _ROSTER_GROUPS.items():
        out.extend(
            {
                "key": k,
                "label": _ROSTER_LABELS.get(k, k),
                "symbol": BENCHMARK_ROSTER[k],
                "group": group,
                "i18n": {"group": ui_msg(f"investments.benchmark.group.{_GROUP_KEYS[group]}")},
            }
            for k in keys
        )
    out.append(
        {
            "key": "",
            "label": _ROSTER_LABELS[""],
            "symbol": "",
            "group": "",
            "i18n": {"label": ui_msg("investments.benchmark.none")},
        }
    )
    return out


def custom_benchmark_entry(key: str) -> dict | None:
    """A picker entry for a typed-in benchmark: `SYMBOL • Name`, under "Your benchmark"."""
    inst = benchmark_instrument(key)
    if not inst:
        return None
    symbol = inst.get("symbol") or key
    name = inst.get("name") or ""
    label = f"{symbol} • {name}" if name and name != symbol else symbol
    return {
        "key": symbol,
        "label": label,
        "symbol": symbol,
        "group": "Your benchmark",
        "i18n": {"group": ui_msg("investments.benchmark.group.own")},
    }


# ── Internal helpers ────────────────────────────────────────────────────────────────


def _align_vectors(
    port_dates: list[str],
    port_returns: list[float],
    anchor_dates: list[str],
    anchor_returns: list[float],
) -> tuple[list[float], list[float]]:
    """Return the date-intersection of two (date, return) vectors, sorted ascending.

    Only dates present in BOTH vectors are kept. The returns at those dates are aligned.
    """
    anchor_map = dict(zip(anchor_dates, anchor_returns))
    aligned_p: list[float] = []
    aligned_a: list[float] = []
    for d, r in zip(port_dates, port_returns):
        if d in anchor_map:
            aligned_p.append(r)
            aligned_a.append(anchor_map[d])
    return aligned_p, aligned_a


# Public for a caller that lines up its own two return vectors (the followed-portfolio compare).
align_vectors = _align_vectors


def _daily_return_series_from_value_series(
    start: str,
    end: str,
) -> tuple[list[str], list[float], list[float | None], bool]:
    """The book's daily total returns and the cumulative path they chain to.

    Money added or taken out is neutralized with the SAME flows the TWR uses, so buying is not
    a gain and selling is not a drop. Income (daily_total_value) is money the book paid out: a
    positive pocket flow. Without that feed the series is price-only.

    Returns (dates, daily_returns, path, income_overlay): the first two have length N-1 for N
    value points from the first day anything was held; `path` has length N and starts at 1.0.
    """
    series, income, overlay = _value_points(start, end)
    # Days before anything was held are no calm days: they would water every figure down.
    first = next((i for i, pt in enumerate(series) if pt["value"] > 0), len(series))
    series = series[first:]
    if len(series) < MIN_VALUE_POINTS:
        return [], [], [], False

    from backend.core.fx import base_currency
    from backend.services.returns import cash_flows as _cash_flows

    try:
        flows, _ = _cash_flows(start, end, base_currency())
    except Exception:
        _log.warning("risk metrics: cash flows unavailable, returns not neutralized", exc_info=True)
        flows = []

    daily = daily_returns(series, flows + income)
    path: list[float | None] = [1.0]
    level = 1.0
    for r in daily:
        level *= 1.0 + r
        path.append(round(level, 8))
    return [pt["date"] for pt in series[1:]], daily, path, overlay


def _value_points(start: str, end: str) -> tuple[list[dict], list[tuple[str, float]], bool]:
    """``(series, income flows, has income overlay)``: the daily value points, with each day's
    income as a positive flow when the income feed is available."""
    try:
        from backend.services import daily_total_value as dtv

        feed = dtv.total_value_series(start, end).get("series") or []
        if len(feed) >= MIN_VALUE_POINTS:
            income = [
                (now["date"], now["income_cum_base"] - prev["income_cum_base"])
                for prev, now in zip(feed, feed[1:])
                if now["income_cum_base"] != prev["income_cum_base"]
            ]
            return [{"date": p["date"], "value": p["value_base"]} for p in feed], income, True
    except Exception:
        _log.debug("daily_total_value unavailable; falling back to price-only series")

    from backend.services import portfolio_history as ph

    points = ph.portfolio_value_series(start, end, "daily").get("series") or []
    return [{"date": p["date"], "value": p.get("value_base") or 0} for p in points], [], False


def _benchmark_daily_returns(
    symbol: str, start: str, end: str
) -> tuple[list[str], list[float]] | None:
    """Fetch a benchmark's daily price-return vector over [start, end].

    Returns (dates, daily_returns) or None when the instrument is not found, has no
    price_source_id, or has too few price points — graceful degrade, no synthetic data.
    """
    from backend.services.returns import benchmark_price_series

    inst = benchmark_instrument(symbol)
    if not inst:
        return None

    pid = inst.get("price_source_id") or ""
    if not pid:
        return None

    prices = benchmark_price_series(pid, start, end)
    if len(prices) < MIN_VALUE_POINTS:
        return None

    dates: list[str] = []
    returns: list[float] = []
    for i in range(1, len(prices)):
        p0 = float(prices[i - 1]["price"])
        p1 = float(prices[i]["price"])
        if p0 > 0:
            dates.append(prices[i]["date"])
            returns.append(p1 / p0 - 1.0)
    return (dates, returns) if len(dates) >= MIN_VALUE_POINTS else None


def _spy_daily_returns(start: str, end: str) -> tuple[list[str], list[float]] | None:
    """Fetch SPY's daily price-return vector over [start, end] for Beta computation.

    Returns (dates, daily_returns) or None when SPY is not in InstrumentStore or has
    too few price points — graceful degrade (`spy_anchored=false`), no synthetic data.
    """
    return _benchmark_daily_returns(CANONICAL_BETA_SYMBOL, start, end)


# ── Public orchestrator ────────────────────────────────────────────────────────────


def portfolio_risk(
    period: str = "1Y",
    benchmark: str | None = None,
    *,
    today: date | None = None,
) -> dict:
    """Compute the risk-metrics block for the §schema dict.

    Pulls the daily total-return vector + TR cumulative path from the series feed /
    portfolio_history, computes Beta against the SELECTED benchmark (the user's visual
    pick), or falls back to SPY when no benchmark is selected or it has no price series.

    Beta denominator selection:
      - benchmark provided and resolvable with sufficient price series → use it
      - otherwise fall back to the canonical SPY anchor

    Returns the §schema dict. On any exception the outer handler should catch and return
    null (see api/returns.py); internally we return a null-filled dict on data-insufficient
    paths so the caller always gets the full shape.
    """
    from backend.services import returns as returns_svc
    from backend.services.returns import _resolve_benchmark_instrument

    t = today or user_today()
    start, end = returns_svc.resolve_period(period, today=t)

    # ── Daily return vector + TR path ────────────────────────────────────────────
    port_dates, port_daily, tr_path, income_overlay = _daily_return_series_from_value_series(
        start, end
    )

    value_points = len(port_dates)
    sufficient = value_points >= MIN_VALUE_POINTS

    # ── Volatility ────────────────────────────────────────────────────────────────
    vol = volatility_annualized(port_daily) if sufficient else None

    # ── Beta — use the selected benchmark, fall back to SPY ───────────────────────
    # Resolve the visual benchmark symbol first so we can try it before falling back.
    beta_symbol = CANONICAL_BETA_SYMBOL  # default
    if benchmark:
        bench_symbol_candidate = BENCHMARK_ROSTER.get(benchmark, benchmark)
        if bench_symbol_candidate:
            beta_symbol = bench_symbol_candidate

    beta_result = _benchmark_daily_returns(beta_symbol, start, end)
    # If the selected benchmark had no usable series, fall back to the canonical anchor.
    if beta_result is None and beta_symbol != CANONICAL_BETA_SYMBOL:
        beta_symbol = CANONICAL_BETA_SYMBOL
        beta_result = _benchmark_daily_returns(CANONICAL_BETA_SYMBOL, start, end)

    beta_anchored = beta_result is not None
    beta: float | None = None
    if beta_anchored and sufficient:
        beta_dates, beta_daily = beta_result
        aligned_p, aligned_a = _align_vectors(port_dates, port_daily, beta_dates, beta_daily)
        if len(aligned_p) >= MIN_VALUE_POINTS:
            beta = beta_vs(aligned_p, aligned_a)
        else:
            beta_anchored = False

    # ── Sharpe ────────────────────────────────────────────────────────────────────
    # Annualized return from portfolio TWR (consistent with what the user sees on screen).
    sharpe_val: float | None = None
    short_window = False
    try:
        port_ret = returns_svc.portfolio_returns(period, today=t)
        twr_block = port_ret.get("twr")
        annualized_flag = bool(port_ret.get("annualized", False))
        if twr_block is not None:
            ann_ret = (
                twr_block.get("annualized") if annualized_flag else twr_block.get("period_return")
            )
            short_window = not annualized_flag
            sharpe_val = sharpe(ann_ret, vol)
    except Exception:
        _log.debug("portfolio_returns unavailable for Sharpe numerator")

    # ── Max drawdown ──────────────────────────────────────────────────────────────
    mdd = max_drawdown(tr_path) if tr_path and len(tr_path) >= MIN_VALUE_POINTS else None

    # ── Summary ───────────────────────────────────────────────────────────────────
    summary = risk_summary(vol, beta, sharpe_val, mdd, short_window=short_window)
    summary_parts = [
        msg for _, msg in risk_summary_parts(vol, beta, sharpe_val, mdd, short_window=short_window)
    ]

    # ── Benchmark block (the user's VISUAL pick) ──────────────────────────────────
    benchmark_block: dict = {"key": "", "symbol": "", "instrument_id": "", "resolved": False}
    bench_resolved = False
    if benchmark:
        # Roster-key alias: map a roster key through BENCHMARK_ROSTER, else pass through.
        bench_symbol = BENCHMARK_ROSTER.get(benchmark, benchmark)
        bench_key = benchmark if benchmark in BENCHMARK_ROSTER else ""
        inst = _resolve_benchmark_instrument(bench_symbol)
        if inst:
            benchmark_block = {
                "key": bench_key,
                "symbol": inst.get("symbol") or bench_symbol,
                "instrument_id": inst.get("id") or "",
                "resolved": True,
            }
            bench_resolved = True
        else:
            benchmark_block = {
                "key": bench_key,
                "symbol": bench_symbol,
                "instrument_id": "",
                "resolved": False,
            }

    return {
        "period": period.upper(),
        "volatility": round(vol, 6) if vol is not None else None,
        "beta_vs_spy": round(beta, 6) if beta is not None else None,
        "beta_symbol": beta_symbol,  # the actual symbol beta was computed against
        "sharpe": round(sharpe_val, 6) if sharpe_val is not None else None,
        "max_drawdown": round(mdd, 6) if mdd is not None else None,
        "summary": summary,
        "i18n": {"summary_parts": summary_parts},
        "benchmark": benchmark_block,
        "annualization_factor": ANNUALIZATION_FACTOR,
        "risk_free_rate": RISK_FREE_RATE,
        "data_quality": {
            "value_points": value_points,
            "sufficient": sufficient,
            "spy_anchored": beta_anchored,
            "benchmark_resolved": bench_resolved,
            "fx_approximate": False,  # passthrough placeholder (series feed sets this)
            "has_unrecorded_risk": False,  # passthrough placeholder
            "income_overlay": income_overlay,
        },
    }
