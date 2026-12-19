"""The ``lucius`` route (flag ``notify_user``): one setting decides where Lucius reaches the owner.

Run:
    .venv/bin/python3 -m pytest tests/test_lucius_route.py -v
"""

from __future__ import annotations

import asyncio

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.core import channels
from backend.services import notify_routes

pytestmark = pytest.mark.flags(notify_user=True)

EXTERNAL = ("telegram", "phone_push", "webhook", "email")


@pytest.fixture
def registry(db_isolated):
    """A known channel registry: in_app plus four recording external channels."""
    import backend.services.notify  # noqa: F401  # registers the in-app channel at import

    saved = channels.registered_channels()
    channels._CHANNELS.clear()
    sent: dict[str, list[str]] = {}

    def _recorder(name):
        async def send(message):
            sent.setdefault(name, []).append(message)
            return {"sent": 1}

        return send

    for name in ("in_app", *EXTERNAL):
        channels.register_channel(name, _recorder(name))
    yield sent
    channels._CHANNELS.clear()
    channels._CHANNELS.update(saved)


@pytest.fixture
def available(monkeypatch):
    """Set which external channels are connected (``available_channel_ids``)."""

    def _set(ids):
        monkeypatch.setattr(notify_routes, "available_channel_ids", lambda: set(ids))

    _set(EXTERNAL)
    return _set


@pytest.fixture
def stored(db_isolated):
    """Store ``notify_routes`` in the (isolated) watchlist config, as the settings write does."""
    from backend.db import WatchlistStore

    def _patch(routes):
        WatchlistStore().update_config({"notify_routes": routes})

    _patch({"news": []})
    return _patch


def test_never_chosen_means_everything_connected_but_email(registry, available, stored):
    assert notify_routes.lucius_choice() is None
    assert set(notify_routes.lucius_channels()) == {"telegram", "phone_push", "webhook"}


def test_never_chosen_uses_email_when_it_is_the_only_one(registry, available, stored):
    available({"email"})
    assert notify_routes.lucius_channels() == ["email"]


def test_never_chosen_skips_a_channel_that_is_not_connected(registry, available, stored):
    available({"telegram"})
    assert notify_routes.lucius_channels() == ["telegram"]


def test_a_choice_is_exact_and_empty_means_in_app_only(registry, available, stored):
    stored({"lucius": ["phone_push"]})
    assert notify_routes.lucius_channels() == ["phone_push"]
    stored({"lucius": []})
    assert notify_routes.lucius_choice() == []
    assert notify_routes.lucius_channels() == []


def test_patching_another_kind_leaves_lucius_unchosen():
    merged = notify_routes.merge_routes({"news": []}, {"price_alerts": []})
    assert "lucius" not in merged
    assert "lucius" not in notify_routes.routes_from_config({"notify_routes": {"news": []}})


def test_patching_lucius_stores_it_and_another_patch_keeps_it(monkeypatch):
    monkeypatch.setattr(notify_routes, "_known_external_ids", lambda: {"telegram", "email"})
    merged = notify_routes.merge_routes({}, {"lucius": ["telegram", "in_app"]})
    assert merged["lucius"] == ["telegram"]
    again = notify_routes.merge_routes(merged, {"news": ["email"]})
    assert again["lucius"] == ["telegram"] and again["news"] == ["email"]


def test_an_unreadable_setting_reaches_every_registered_channel(registry, available, monkeypatch):
    from backend.services import watchlist

    def _boom():
        raise OSError("disk gone")

    monkeypatch.setattr(watchlist, "read_watchlist", _boom)
    with pytest.raises(OSError):
        notify_routes.lucius_choice()
    assert set(notify_routes.lucius_channels()) == set(EXTERNAL)


def test_a_notice_follows_the_choice(registry, available, stored):
    from backend.services import notify

    stored({"lucius": ["phone_push"]})
    assert notify.external_channels() == ["phone_push"]
    results = asyncio.run(notify.notify("x"))
    assert set(results) == {"in_app", "phone_push"}
    assert "telegram" not in registry


def test_with_the_flag_off_nothing_changes(registry, available, stored, monkeypatch):
    from backend.services import connectors, notify
    from tests.flags import flags

    stored({"lucius": ["phone_push"]})
    monkeypatch.setattr(connectors, "notifiable_channels", lambda: [])
    with flags(notify_user=False):
        assert notify.external_channels() == list(EXTERNAL)
        assert set(asyncio.run(notify.notify("x"))) == {"in_app", *EXTERNAL}
        assert "lucius" not in notify_routes.routes_from_config(
            {"notify_routes": {"lucius": ["email"]}}
        )
        assert "lucius" not in _client().get("/api/alert-channels").json()


def _client() -> TestClient:
    from backend.api.watchlist import router

    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def test_alert_channels_reports_the_choice(registry, stored, monkeypatch):
    from backend.services import connectors

    monkeypatch.setattr(
        connectors,
        "notifiable_channels",
        lambda: [
            {"id": "telegram", "label": "Telegram", "available": True},
            {"id": "webhook", "label": "Webhook", "available": False},
        ],
    )
    body = _client().get("/api/alert-channels").json()
    assert body["lucius"] == {"chosen": False, "channels": ["telegram"]}

    stored({"lucius": ["webhook"]})
    body = _client().get("/api/alert-channels").json()
    assert body["lucius"] == {"chosen": True, "channels": ["webhook"]}


def test_capture_follows_the_choice_but_never_email_or_webhook(registry, available, stored):
    from backend.ai import capture

    stored({"lucius": ["phone_push", "email", "webhook"]})
    assert capture._notify_channels() == ["in_app", "phone_push"]
    stored({"lucius": []})
    assert capture._notify_channels() == ["in_app"]


def test_with_the_flag_off_a_stored_choice_is_kept_and_cannot_be_patched():
    from backend.core.errors import ValidationError
    from tests.flags import flags

    with flags(notify_user=False):
        merged = notify_routes.merge_routes({"lucius": ["telegram"]}, {"news": []})
        assert merged["lucius"] == ["telegram"]
        with pytest.raises(ValidationError):
            notify_routes.merge_routes({}, {"lucius": []})


# ── the main choice: alert kinds and price alerts follow it ──────────────────────


def test_an_alert_kind_without_its_own_channels_follows_the_main_choice(
    registry, available, stored
):
    stored({"news": [], "watch_alerts": ["webhook"]})
    assert set(notify_routes.channels_for("news")) == {"telegram", "phone_push", "webhook"}
    assert notify_routes.channels_for("watch_alerts") == ["webhook"]
    stored({"lucius": ["phone_push"], "news": [], "watch_alerts": ["webhook"]})
    assert notify_routes.channels_for("news") == ["phone_push"]
    assert notify_routes.channels_for("watch_alerts") == ["webhook"]
    stored({"lucius": [], "news": []})
    assert notify_routes.channels_for("news") == []


def test_in_app_only_is_a_choice_once_made_and_null_follows_again(registry, available, stored):
    quiet = notify_routes.merge_routes({"lucius": ["telegram"]}, {"news": []})
    stored(quiet)
    assert notify_routes.channels_for("news") == []
    assert notify_routes.channels_for("watch_alerts") == ["telegram"]
    back = notify_routes.merge_routes(quiet, {"news": None})
    assert "chosen" not in back
    stored(back)
    assert notify_routes.channels_for("news") == ["telegram"]


def test_changing_one_kind_never_stores_the_main_choice_on_the_others(registry, available):
    merged = notify_routes.merge_routes({"lucius": ["telegram"]}, {"news": ["email"]})
    assert merged["watch_alerts"] == [] and merged["price_alerts"] == []
    assert notify_routes.follows(merged, "watch_alerts")


def test_clearing_the_main_choice_reaches_everything_connected_again():
    assert "lucius" not in notify_routes.merge_routes({"lucius": ["email"]}, {"lucius": None})


def test_the_flag_off_ignores_following_and_keeps_the_mark(registry, available, stored):
    from tests.flags import flags

    stored({"lucius": ["telegram"], "news": []})
    with flags(notify_user=False):
        assert notify_routes.channels_for("news") == []
        merged = notify_routes.merge_routes({"news": [], "chosen": ["news"]}, {"watch_alerts": []})
    assert merged["chosen"] == ["news"]


def test_the_config_route_takes_null_and_ignores_an_older_apps_echo(registry, available, stored):
    from backend.db import WatchlistStore

    def patch(routes):
        res = _client().patch("/api/watchlist/config", json={"notify_routes": routes})
        assert res.status_code == 200, res.text
        return WatchlistStore().get_config()["notify_routes"]

    assert patch({"news": []})["chosen"] == ["news"]
    assert "chosen" not in patch({"news": None})
    # An older iOS build sends every kind with each switch; only the switched one is a choice.
    echoed = patch({"price_alerts": [], "watch_alerts": ["telegram"], "news": []})
    assert echoed["chosen"] == ["watch_alerts"]
    routes = _client().get("/api/alert-channels").json()["routes"]
    assert routes["watch_alerts"] == {"follows": False, "channels": ["telegram"]}
    assert routes["news"]["follows"] is True


def _alert(**extra):
    from backend.services import alerts

    return alerts.apply_alert_change(
        {"type": "create", "ticker": "ACME", "op": ">=", "value": 10, **extra}
    )


def test_a_price_alert_follows_until_given_its_own_channels(registry, available, stored):
    from backend.services import alerts

    stored({"lucius": ["telegram"]})
    follower, own, quiet = _alert(), _alert(channels=["email"]), _alert(channels=[])
    stored({"lucius": ["phone_push"]})
    by_id = {a["id"]: a for a in alerts.alerts_by_ticker()["ACME"]}
    assert by_id[follower["id"]]["channels"] == ["phone_push"]
    assert by_id[follower["id"]]["follows"] is True
    assert by_id[own["id"]]["channels"] == ["email"]
    assert by_id[quiet["id"]]["channels"] == [] and by_id[quiet["id"]]["follows"] is False

    change = {"type": "update", "id": own["id"]}
    assert alerts.apply_alert_change({**change, "note": "x"})["channels"] == ["email"]
    assert alerts.apply_alert_change({**change, "follows": True})["channels"] == ["phone_push"]
    assert alerts.apply_alert_change({**change, "channels": []})["follows"] is False


def test_a_price_alert_from_before_the_flag(registry, available, stored):
    from backend.services import alerts
    from tests.flags import flags

    stored({"lucius": ["phone_push"], "price_alerts": []})
    with flags(notify_user=False):
        silent, own = _alert(), _alert(channels=["telegram"])
        assert "follows" not in silent and silent["channels"] == []
    by_id = {a["id"]: a for a in alerts.list_alerts()}
    assert by_id[silent["id"]]["channels"] == ["phone_push"]
    assert by_id[own["id"]]["channels"] == ["telegram"]
    with flags(notify_user=False):
        assert alerts.list_alerts()[0].keys() == silent.keys()
