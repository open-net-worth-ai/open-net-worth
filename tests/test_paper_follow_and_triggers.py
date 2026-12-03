"""A ticker held on paper is followed like a watched one (names only, through core.paper_follow):
its news is polled into the asset page's stories but never Intel's scan pool, a review reads
those stored stories, and a big move, a stop loss or a broken limit starts an autopilot review
once a day, telling Lucius why. ACME is 100 USD; no network and no model are touched."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

from backend.core import headless_turn, paper_follow
from backend.core.automation_runner import get_automation_approval
from backend.services import prices
from backend.services.paper_trading import (
    autopilot_run,
    autopilot_watch,
    facade,
    follow,
    news,
    views,
)
from backend.services.paper_trading.facade import place
from backend.services.paper_trading.service import apply_paper_change
from tests.paper_helpers import NOW


def _auto_portfolio(mandate: dict | None = None) -> str:
    pid = apply_paper_change(
        {
            "op": "create",
            "name": "Auto",
            "cash": 10_000,
            "home_currency": "USD",
            "mandate": mandate or {"max_position_pct": 50},
        }
    )["portfolio"]["id"]
    order = {"asset_key": "inst:inst_acme", "side": "buy", "quantity": 10, "override_mandate": True}
    place(pid, order)
    apply_paper_change({"op": "autopilot", "id": pid, "mode": "auto"})
    return pid


# ── follow ──────────────────────────────────────────────────────────────────────────────────


def test_paper_tickers_are_offered_by_name_only(paper_db):
    pid = _auto_portfolio()
    place(pid, {"asset_key": "inst:inst_coin", "side": "buy", "quantity": 1})
    rows = follow.held_tickers()
    assert {r["price_source_id"] for r in rows} == {"ACME", "acme-coin"}
    assert all(set(r) == {"instrument_id", "price_source_id", "label", "asset_class"} for r in rows)
    follow.register()
    try:
        assert {r["instrument_id"] for r in paper_follow.followed()} == {"inst_acme", "inst_coin"}
    finally:
        paper_follow.register_provider(None)


def test_intel_polls_paper_tickers_for_the_asset_page_only(monkeypatch):
    from backend.monitoring import rss_poller

    paper_follow.register_provider(
        lambda: [
            {
                "instrument_id": "inst_x",
                "price_source_id": "ACME",
                "label": "Acme",
                "asset_class": "equity",
            },
            {
                "instrument_id": "inst_held",
                "price_source_id": "HELD",
                "label": "Held",
                "asset_class": "equity",
            },
        ]
    )
    polled: list[list[dict]] = []

    async def fake_gather(feeds, **kw):
        polled.append(feeds)
        return []

    monkeypatch.setattr(rss_poller, "gather_rss", fake_gather)
    try:
        assert asyncio.run(rss_poller._poll_paper_tickers({"inst_held"})) == 1
    finally:
        paper_follow.register_provider(None)
    [feeds] = polled
    assert feeds and all(f["subjects"] == ["asset:inst_x"] for f in feeds)  # never scan:intel


def test_a_failing_provider_follows_nothing():
    paper_follow.register_provider(lambda: 1 / 0)
    try:
        assert paper_follow.followed() == []
    finally:
        paper_follow.register_provider(None)


# ── news ────────────────────────────────────────────────────────────────────────────────────


def test_a_review_reads_the_stored_stories_first(paper_db, monkeypatch):
    from backend.services import asset_detail

    monkeypatch.setattr(
        asset_detail,
        "stored_news",
        lambda inst: [
            {
                "title": "Acme wins a big order",
                "source": "Wire",
                "url": "https://x/1",
                "published_at": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
            }
        ],
    )
    monkeypatch.setattr(news, "pinned_urlopen", lambda *a, **k: 1 / 0)  # never fetched
    # The two-week window is read as of the suite's NOW, not the wall clock, or the story
    # above ages out of it (failed on every run from 2026-12-01).
    real = news.for_holdings
    monkeypatch.setattr(news, "for_holdings", lambda holdings, now=None: real(holdings, now or NOW))
    pid = _auto_portfolio()
    [acme] = facade.news(pid)["holdings"]
    assert [h["title"] for h in acme["headlines"]] == ["Acme wins a big order"]
    assert acme["note"] is None


# ── triggers ────────────────────────────────────────────────────────────────────────────────


def _snapshots(monkeypatch, price: float, prev: float) -> None:
    monkeypatch.setattr(
        prices,
        "fetch_quote_snapshots",
        lambda syms: {s: {"price": price, "prev_close": prev} for s in syms},
    )


def test_a_big_move_starts_a_review_once_a_day(paper_db, monkeypatch):
    pid = _auto_portfolio()
    _snapshots(monkeypatch, 100.0, 106.0)
    assert autopilot_watch.check(NOW) == [pid]
    a = views.page(pid)["autopilot"]
    assert a["review_soon"]
    assert autopilot_watch.check(NOW) == []  # the same reason, the same day: once


def test_a_quiet_day_starts_nothing(paper_db, monkeypatch):
    _auto_portfolio()
    _snapshots(monkeypatch, 100.0, 99.0)
    assert autopilot_watch.check(NOW) == []


def test_a_stop_loss_and_a_broken_limit_are_reasons(paper_db, monkeypatch):
    from backend.services.paper_trading import qa_quotes

    pid = _auto_portfolio({"max_position_pct": 5, "stop_loss_pct": 10})
    qa_quotes.set_state(prices={"ACME": 85.0})
    _snapshots(monkeypatch, 85.0, 86.0)
    from backend.services.paper_trading import service

    found = autopilot_watch.reasons_for(service.portfolio(pid), NOW)
    assert set(found) == {"stop:ACME", "limit:max_position_pct"}
    assert "past the 10% stop loss" in found["stop:ACME"]


def test_the_review_knows_why_it_ran_and_history_says_so(paper_db, monkeypatch):
    pid = _auto_portfolio()
    _snapshots(monkeypatch, 100.0, 106.0)
    autopilot_watch.check(NOW)
    seen: dict = {}

    async def runner(prompt, **kw):
        seen["prompt"] = prompt
        facade.record_memo(get_automation_approval().paper_portfolio_id, "Held.", None)
        return ""

    monkeypatch.setattr(headless_turn, "_runner", runner)
    asyncio.run(autopilot_run.review(pid))
    assert "started early because: ACME fell 5.7% in its last session" in seen["prompt"]
    [run] = views.page(pid)["autopilot"]["runs"]
    assert run["trigger"] == "ACME fell 5.7% in its last session"


def test_review_now_is_its_own_reason(paper_db, monkeypatch):
    pid = _auto_portfolio()
    apply_paper_change({"op": "autopilot_run_now", "id": pid})

    async def runner(prompt, **kw):
        facade.record_memo(get_automation_approval().paper_portfolio_id, "Held.", None)
        return ""

    monkeypatch.setattr(headless_turn, "_runner", runner)
    asyncio.run(autopilot_run.review(pid))
    assert views.page(pid)["autopilot"]["runs"][0]["trigger"] == "Review now"


# ── outbound reads ──────────────────────────────────────────────────────────────────────────


def _bind(**kw):
    from backend.core.automation_runner import AutomationApprovalContext, bind_automation_approval

    return bind_automation_approval(
        AutomationApprovalContext(run_id="r", session_id="", mode="manual", **kw)
    )


class _Search:
    def __init__(self, fail: bool = False):
        self.fail = fail

    async def search(self, query, max_results):
        if self.fail:
            raise RuntimeError("provider down")
        return [{"url": "https://x/1", "title": "Acme beats", "content": "Acme beat estimates."}]


def test_a_review_may_search_and_its_run_shows_what_it_looked_up(paper_db, monkeypatch):
    from backend.ai.tools import misc, registry

    pid = _auto_portfolio()
    apply_paper_change({"op": "autopilot_run_now", "id": pid})
    seen: dict = {}
    provider = _Search()
    monkeypatch.setattr(misc, "get_search_provider", lambda: provider)

    async def runner(prompt, **kw):
        seen["tools"] = kw["allowed_tools"]
        seen["search"], _ = await registry.dispatch("web_search", {"query": "ACME earnings"})
        provider.fail = True
        try:
            await registry.dispatch("web_search", {"query": "a search that failed"})
        except RuntimeError:
            pass
        seen["fetch"], _ = await registry.dispatch("fetch_page", {"url": "https://x/1"})
        facade.record_memo(get_automation_approval().paper_portfolio_id, "Held.", None)
        return ""

    monkeypatch.setattr(headless_turn, "_runner", runner)
    asyncio.run(autopilot_run.review(pid))
    assert "Acme beats" in seen["search"]
    assert "REFUSED" in seen["fetch"]  # a page the model picks: never
    assert {"web_search", "x_search", "get_watchlist", "get_intel_digest"} <= set(seen["tools"])
    [run] = views.page(pid)["autopilot"]["runs"]
    # Only the search that RAN is listed; the failed one and the refused fetch are not.
    assert run["looked_up"] == [{"tool": "web_search", "query": "ACME earnings"}]


def test_a_review_stops_searching_at_its_cap():
    from backend.ai import simulation_guard
    from backend.core.automation_runner import reset_automation_approval

    log: list = [{"tool": "web_search", "query": "q"}] * simulation_guard.MAX_OUTBOUND
    token = _bind(
        automation_id="autopilot:p",
        simulation_only=True,
        outbound_reads=frozenset({"web_search"}),
        outbound_log=log,
    )
    try:
        refused = simulation_guard.refusal("web_search")
        assert refused is not None and "its limit" in refused[0]
    finally:
        reset_automation_approval(token)


def test_a_paper_automation_still_cannot_search():
    from backend.ai import simulation_guard
    from backend.core.automation_runner import reset_automation_approval

    token = _bind(automation_id="auto_1", simulation_only=True)
    try:
        assert simulation_guard.refusal("web_search") is not None
        assert simulation_guard.refusal("yahoo_get_price_history") is not None
    finally:
        reset_automation_approval(token)


def test_a_page_fetch_or_a_write_is_never_an_outbound_read_even_if_named():
    from backend.ai import simulation_guard
    from backend.core.automation_runner import reset_automation_approval

    token = _bind(
        automation_id="autopilot:p",
        simulation_only=True,
        outbound_reads=frozenset({"fetch_page", "delete_accounts"}),
    )
    try:
        assert simulation_guard.refusal("fetch_page") is not None
        assert simulation_guard.refusal("delete_accounts") is not None
    finally:
        reset_automation_approval(token)
