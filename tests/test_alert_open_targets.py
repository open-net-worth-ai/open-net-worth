"""Alerts and card reminders have a title and say what a tap opens (flag ``notify_user``).

Run:
    ../../.venv/bin/python3 -m pytest -q tests/test_alert_open_targets.py
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from tests.flags import flags

SIGNAL = {
    "id": "st_price",
    "label": "ACME — price alert",
    "ticker": "ACME",
    "current_summary": "ACME fell 5.2% to 94.80.",
}
EXPLAINED = {"what_happened": "ACME fell 6%.", "why": "Weak guidance."}


class Phone:
    """A stand-in phone channel that records what each push carried."""

    def __init__(self) -> None:
        self.pushes: list[SimpleNamespace] = []
        self.results: list[dict] = []

    async def __call__(self, message, title=None, open=None):
        self.pushes.append(SimpleNamespace(message=message, title=title, open=open))
        return self.results.pop(0) if self.results else {"sent": 1}

    @property
    def last(self) -> SimpleNamespace:
        return self.pushes[-1]


@pytest.fixture(autouse=True)
def _senders_imported():
    """Import every sender first: importing one registers the real channels, which would
    replace a stand-in registered before it."""
    import backend.monitoring.analyst  # noqa: F401
    import backend.monitoring.price_monitor  # noqa: F401
    import backend.monitoring.watch_analyst  # noqa: F401
    import backend.services.automations.executors  # noqa: F401
    import backend.services.notify  # noqa: F401


@pytest.fixture
def phone(db_isolated, monkeypatch):
    from backend.core import channels

    fake = Phone()
    monkeypatch.setitem(channels._CHANNELS, "phone_push", fake)
    return fake


@pytest.fixture
def telegram(db_isolated, monkeypatch):
    from backend.core import channels

    sent: list[str] = []

    async def fake(message):
        sent.append(message)
        return {"sent": 1}

    monkeypatch.setitem(channels._CHANNELS, "telegram", fake)
    return sent


def _run(coro):
    return asyncio.run(coro)


def _price_alert(channels=("phone_push",)):
    from backend.monitoring import price_monitor

    _run(price_monitor._push_external_alert(dict(SIGNAL), list(channels)))


def _watch_alert(monkeypatch, channels=("phone_push",)):
    from backend.monitoring import watch_analyst
    from backend.services import notify_routes

    monkeypatch.setattr(notify_routes, "channels_for", lambda kind: list(channels))
    story = {"id": "st_watch", "explained": dict(EXPLAINED), "label": "ACME"}
    with flags(intel_delivery_decider=False):
        _run(watch_analyst._deliver("ACME", story))


def _analysis(monkeypatch, ticker="ACME", channels=("phone_push",)):
    from backend.monitoring import analyst

    config = {"config": {"notify_routes": {"news": list(channels)}}}
    monkeypatch.setattr(analyst, "read_watchlist", lambda: config)
    monkeypatch.setattr(analyst.alert_feed, "record_analysis_push", lambda *a, **k: None)
    parsed = {"headline": "Guidance cut", "message": "ACME cut guidance."}
    _run(analyst._push_analysis("ACME Inc", ticker, parsed, story_id="st_news"))


def _decided_row(**over) -> dict:
    row = {
        "id": "dlv_1",
        "source": "watch_alert",
        "route_key": "watch_alerts",
        "channels": ["phone_push"],
        "story_id": "st_1",
        "ticker": "ACME",
        "label": "ACME",
    }
    return {**row, **over}


def _send_now(monkeypatch, row: dict) -> None:
    from backend.monitoring import delivery_send

    async def no_mark(*a, **k):
        return None

    monkeypatch.setattr(delivery_send, "mark_told", no_mark)
    _run(delivery_send.send_now(row, "👁 **ACME — watch alert**\n\nACME fell 6%."))


def _roundup(monkeypatch) -> None:
    from backend.monitoring import delivery_send
    from backend.services import notify_routes

    async def no_mark(*a, **k):
        return None

    monkeypatch.setattr(delivery_send, "mark_told", no_mark)
    monkeypatch.setattr(notify_routes, "channels_for", lambda kind: ["phone_push"])
    _run(delivery_send.send_roundup([_decided_row()], "Today: ACME fell 6%."))


def _drain() -> None:
    from backend.db.pending_push_store import PendingPushStore
    from backend.monitoring import push_retry

    store = PendingPushStore()
    now = datetime.now(timezone.utc).isoformat()
    for row in store.all():
        store.update_by_id(row["id"], {"next_attempt_at": now})
    _run(push_retry.drain_pending_pushes("test"))


# ── what a tap opens ─────────────────────────────────────────────────────────────────────


@pytest.mark.flags(notify_user=True)
def test_a_price_alert_opens_its_story(phone):
    _price_alert()
    assert phone.last.open == {"screen": "story", "story_id": SIGNAL["id"]}


@pytest.mark.flags(notify_user=True)
def test_a_watch_alert_opens_its_story(phone, monkeypatch):
    _watch_alert(monkeypatch)
    assert phone.last.open == {"screen": "story", "story_id": "st_watch"}


@pytest.mark.flags(notify_user=True)
def test_a_news_analysis_opens_its_story(phone, monkeypatch):
    _analysis(monkeypatch)
    assert phone.last.open == {"screen": "story", "story_id": "st_news"}


@pytest.mark.flags(notify_user=True)
def test_an_alert_the_decider_sends_opens_its_story(phone, monkeypatch):
    _send_now(monkeypatch, _decided_row())
    assert phone.last.open == {"screen": "story", "story_id": "st_1"}


@pytest.mark.flags(notify_user=True)
def test_a_roundup_opens_intelligence(phone, monkeypatch):
    _roundup(monkeypatch)
    assert phone.last.open == {"screen": "intelligence"}


@pytest.mark.flags(notify_user=True)
def test_a_retried_alert_keeps_its_target(phone, monkeypatch):
    phone.results = [{"sent": 0}]
    _send_now(monkeypatch, _decided_row())
    assert len(phone.pushes) == 1
    _drain()
    assert len(phone.pushes) == 2
    assert phone.last.open == {"screen": "story", "story_id": "st_1"}


@pytest.mark.flags(notify_user=True)
def test_a_retry_queued_before_the_upgrade_still_sends(phone):
    from backend.db.pending_push_store import PendingPushStore

    now = datetime.now(timezone.utc).isoformat()
    PendingPushStore().add("Analysis — ACME", ["phone_push"], "ACME", "ACME", now)
    _drain()
    assert phone.last.message == "Analysis — ACME"
    assert phone.last.open is None
    assert PendingPushStore().all() == []


@pytest.mark.flags(notify_user=True)
def test_an_alert_with_no_story_has_no_target(phone, monkeypatch):
    _send_now(monkeypatch, _decided_row(story_id=""))
    assert phone.last.open is None


@pytest.mark.flags(notify_user=True)
def test_a_card_reminder_opens_the_card(phone, monkeypatch):
    from backend.services.automations import executors

    summary = SimpleNamespace(
        paid=False,
        partial=False,
        days_until_due=3,
        currency="USD",
        last_statement_balance=120.0,
        payment_amount=None,
    )
    monkeypatch.setattr("backend.services.card_statements.statement_summary", lambda _id: summary)
    execution = {"card_account_id": "acct_card", "card_name": "Visa", "channels": ["phone_push"]}
    _run(executors._card_payment_guard({}, execution, {}))
    assert phone.last.open == {"screen": "account", "account_id": "acct_card"}
    assert phone.last.title == "Payment reminder"


# ── titles ───────────────────────────────────────────────────────────────────────────────


@pytest.mark.flags(notify_user=True)
@pytest.mark.parametrize(
    "send, title",
    [
        (lambda mp: _price_alert(), "Price alert — ACME"),
        (lambda mp: _watch_alert(mp), "ACME — watch alert"),
        (lambda mp: _analysis(mp), "Analysis — ACME Inc (ACME)"),
        (lambda mp: _analysis(mp, ticker=""), "Analysis — ACME Inc"),
        (lambda mp: _roundup(mp), "News roundup"),
    ],
    ids=["price", "watch", "analysis", "analysis-no-ticker", "roundup"],
)
def test_each_alert_has_its_title(phone, monkeypatch, send, title):
    send(monkeypatch)
    assert phone.last.title == title


@pytest.mark.parametrize(
    "row, title",
    [
        ({"source": "price_alert", "label": "ACME"}, "Price alert — ACME"),
        ({"source": "crash_watch", "label": "ACME"}, "Price alert — ACME"),
        ({"source": "watch_alert", "ticker": "ACME", "label": "Acme"}, "ACME — watch alert"),
        (
            {"source": "analysis", "label": "ACME Inc", "ticker": "ACME"},
            "Analysis — ACME Inc (ACME)",
        ),
        ({"source": "analysis", "label": "ACME Inc", "ticker": ""}, "Analysis — ACME Inc"),
    ],
)
def test_a_decided_item_uses_the_title_of_its_source(row, title):
    from backend.monitoring import delivery_send

    assert delivery_send.title_for(row) == title


@pytest.mark.flags(notify_user=True)
def test_a_decided_item_is_sent_with_its_title(phone, monkeypatch):
    _send_now(monkeypatch, _decided_row())
    assert phone.last.title == "ACME — watch alert"


@pytest.mark.flags(notify_user=True)
def test_a_retried_alert_keeps_its_title(phone):
    phone.results = [{"sent": 0}]
    _price_alert()
    _drain()
    assert len(phone.pushes) == 2
    assert phone.last.title == "Price alert — ACME"


# ── with the flag off, and Telegram ──────────────────────────────────────────────────────


@pytest.mark.flags(notify_user=False)
def test_with_the_flag_off_alerts_send_no_title_or_target(phone, monkeypatch):
    _price_alert()
    _watch_alert(monkeypatch)
    _analysis(monkeypatch)
    _send_now(monkeypatch, _decided_row())
    _roundup(monkeypatch)
    phone.results = [{"sent": 0}]
    _price_alert()
    _drain()
    assert len(phone.pushes) == 7
    assert all(p.title is None and p.open is None for p in phone.pushes)


def test_telegram_gets_the_same_text_as_before(telegram, monkeypatch):
    def everything() -> list[str]:
        telegram.clear()
        _price_alert(channels=["telegram"])
        _watch_alert(monkeypatch, channels=["telegram"])
        _analysis(monkeypatch, channels=["telegram"])
        return list(telegram)

    with flags(notify_user=False):
        before = everything()
    with flags(notify_user=True):
        after = everything()
    assert len(before) == 3 and after == before
