"""``notify_user`` (flag ``notify_user``): Lucius messages the owner where they chose.

Run:
    ../../.venv/bin/python3 -m pytest -q tests/test_notify_user.py
"""

from __future__ import annotations

import asyncio
import json
from types import SimpleNamespace

import pytest

import backend.db.artifact_store as artifact_store_mod
import backend.services.artifacts as artifacts_service
from backend.core import channels
from backend.db.artifact_store import ArtifactStore
from backend.services import notify_routes
from tests.flags import flags

pytestmark = pytest.mark.flags(notify_user=True)


class Phone:
    """A stand-in phone channel that records what each push carried."""

    def __init__(self) -> None:
        self.pushes: list[SimpleNamespace] = []

    async def __call__(self, message, title=None, open=None):
        self.pushes.append(SimpleNamespace(message=message, title=title, open=open))
        return {"sent": 1}


class Telegram:
    """A stand-in Telegram: text and documents, with a settable result."""

    def __init__(self) -> None:
        self.texts: list[str] = []
        self.docs: list[tuple[str, str]] = []
        self.result: dict = {"sent": 1}

    async def text(self, message):
        self.texts.append(message)
        return self.result

    async def doc(self, content, filename, caption):
        self.docs.append((filename, caption))
        return self.result


@pytest.fixture
def owner(db_isolated, monkeypatch, tmp_path):
    """in_app + a recording Telegram and phone; both available; the owner chose both."""
    import backend.services.notify  # noqa: F401  # registers the real in-app channel
    from backend.db import WatchlistStore

    art_dir = tmp_path / "artifacts"
    art_dir.mkdir()
    monkeypatch.setattr(artifact_store_mod, "ARTIFACTS_DIR", art_dir)
    monkeypatch.setattr(artifact_store_mod, "DATA_DIR", tmp_path)
    monkeypatch.setattr(artifacts_service, "_store", ArtifactStore())
    artifacts_service.begin_turn("s1")

    saved_text, saved_docs = channels.registered_channels(), channels.registered_document_channels()
    in_app = saved_text["in_app"]
    channels._CHANNELS.clear()
    channels._DOCUMENT_CHANNELS.clear()
    phone, telegram = Phone(), Telegram()
    channels.register_channel("in_app", in_app)
    channels.register_channel("phone_push", phone)
    channels.register_channel("telegram", telegram.text)
    channels.register_document_channel("telegram", telegram.doc)
    monkeypatch.setattr(notify_routes, "available_channel_ids", lambda: {"telegram", "phone_push"})
    WatchlistStore().update_config({"notify_routes": {"lucius": ["telegram", "phone_push"]}})
    yield SimpleNamespace(phone=phone, telegram=telegram)
    artifacts_service._turn_ctx.set(None)
    channels._CHANNELS.clear()
    channels._DOCUMENT_CHANNELS.clear()
    channels._CHANNELS.update(saved_text)
    channels._DOCUMENT_CHANNELS.update(saved_docs)


def _send(message, artifact_id=None):
    from backend.services.owner_message import send_to_owner

    return asyncio.run(send_to_owner(message, artifact_id))


def _rows():
    from backend.db import NotificationLogStore

    return NotificationLogStore().all()


def _choose(ids):
    from backend.db import WatchlistStore

    WatchlistStore().update_config({"notify_routes": {"lucius": ids}})


@pytest.fixture
def report(owner):
    return artifacts_service.create_artifact(
        title="Monthly Report — November 2026", content="<html><body>report</body></html>"
    )


@pytest.fixture
def in_automation():
    from backend.core.audit_context import clear_audit_scope, set_audit_scope

    tokens = []

    def _bind(automation_id):
        tokens.append(set_audit_scope("lucius", "automation", automation_id=automation_id))

    yield _bind
    for token in reversed(tokens):
        clear_audit_scope(token)


def test_it_sends_to_every_chosen_channel_and_keeps_one_in_app_row(owner):
    result = _send("Your portfolio fell 1.8%")

    assert result["ok"] and not result["in_app_only"]
    assert set(result["delivered"]) == {"telegram", "phone_push"}
    (row,) = _rows()
    assert (row["title"], row["summary"]) == ("Lucius", "Your portfolio fell 1.8%")
    assert row["session_id"] == "s1"
    assert owner.telegram.texts == ["Your portfolio fell 1.8%"]


def test_the_push_is_titled_lucius_and_opens_the_message(owner):
    _send("Your portfolio fell 1.8%")

    (push,) = owner.phone.pushes
    (row,) = _rows()
    assert push.title == "Lucius"
    assert push.open == {"screen": "message", "signal_id": row["id"], "session_id": "s1"}


def test_outside_a_conversation_the_message_opens_without_one(owner):
    artifacts_service._turn_ctx.set(None)
    _send("Hello")

    (push,) = owner.phone.pushes
    (row,) = _rows()
    assert push.open == {"screen": "message", "signal_id": row["id"]}


def test_a_commitment_reminder_opens_its_commitment(owner, in_automation, monkeypatch):
    from backend.services import commitments

    commitments.create_commitment(
        {
            "id": "com_1",
            "name": "Roof repair",
            "kind": "one_off",
            "actions": [{"label": "Call the roofer", "reminder_automation_id": "auto_1"}],
        }
    )
    commitment_id = commitments.query_commitments()[0]["id"]
    assert commitments.commitment_for_reminder("auto_1") == commitment_id
    in_automation("auto_1")

    _send("Call the roofer today")

    (push,) = owner.phone.pushes
    assert push.open == {"screen": "commitment", "commitment_id": commitment_id}


def test_any_other_automation_opens_the_message(owner, in_automation):
    in_automation("auto_other")

    _send("Weekly summary")

    (push,) = owner.phone.pushes
    assert push.open["screen"] == "message"


def test_a_failed_commitment_lookup_still_sends(owner, in_automation, monkeypatch):
    from backend.services import commitments

    def boom(_):
        raise RuntimeError("db down")

    monkeypatch.setattr(commitments, "commitment_for_reminder", boom)
    in_automation("auto_1")

    result = _send("Call the roofer today")

    assert result["ok"]
    (push,) = owner.phone.pushes
    assert push.open["screen"] == "message"


def test_nothing_connected_is_ok_and_says_in_app_only(owner, monkeypatch):
    monkeypatch.setattr(notify_routes, "available_channel_ids", lambda: set())
    _choose([])

    result = _send("Hello")

    assert (result["ok"], result["in_app_only"]) == (True, True)
    assert len(_rows()) == 1
    assert owner.phone.pushes == [] and owner.telegram.texts == []


def test_a_chosen_channel_that_is_not_set_up_is_skipped(owner, monkeypatch):
    monkeypatch.setattr(notify_routes, "available_channel_ids", lambda: {"phone_push"})

    result = _send("Hello")

    assert result["delivered"]["telegram"] == {"skipped": "not_set_up"}
    assert result["ok"] and not result["in_app_only"]
    assert owner.telegram.texts == []


def test_only_unavailable_channels_chosen_is_in_app_only(owner, monkeypatch):
    monkeypatch.setattr(notify_routes, "available_channel_ids", lambda: set())

    result = _send("Hello")

    assert (result["ok"], result["in_app_only"]) == (True, True)
    assert result["delivered"]["telegram"] == {"skipped": "not_set_up"}


def test_telegram_down_and_nothing_else_is_not_ok(owner):
    _choose(["telegram"])
    owner.telegram.result = {"sent": 0}

    result = _send("Hello")

    assert (result["ok"], result["in_app_only"]) == (False, False)
    assert len(_rows()) == 1


def test_a_report_goes_to_telegram_as_a_file_and_to_the_phone_as_the_message(owner, report):
    result = _send("Spending up 5.8%", report["id"])

    assert result["ok"]
    assert owner.telegram.docs == [(report["filename"], "Spending up 5.8%")]
    assert owner.telegram.texts == []
    (push,) = owner.phone.pushes
    (row,) = _rows()
    assert push.message == "Spending up 5.8%"
    assert push.open == {"screen": "message", "signal_id": row["id"], "session_id": "s1"}
    assert row["artifact_id"] == report["id"]


def test_the_same_report_is_sent_once_a_turn(owner, report):
    _send("Spending up 5.8%", report["id"])
    result = _send("Spending up 5.8% (again)", report["id"])

    assert result["delivered"] == {"all": {"skipped": "already_sent_this_turn"}} and result["ok"]
    assert len(_rows()) == 1
    assert len(owner.phone.pushes) == 1 and len(owner.telegram.docs) == 1


def test_an_unknown_report_sends_nothing(owner):
    from backend.ai.tools.notifications import notify_user

    out, _ = asyncio.run(notify_user({"message": "Here it is", "artifact_id": "art_missing"}))

    assert "error" in json.loads(out)
    assert _rows() == []
    assert owner.phone.pushes == [] and owner.telegram.texts == []


def test_the_tool_returns_the_result(owner):
    from backend.ai.tools.notifications import notify_user

    out, change = asyncio.run(notify_user({"message": "Hello"}))

    assert change is None
    assert json.loads(out)["ok"] is True


def test_with_the_flag_off_notify_user_is_not_offered_or_run(owner):
    from backend.ai.tools import catalog
    from backend.ai.tools._groups import find_tools
    from backend.ai.tools.notifications import notify_user
    from backend.mcp.adapter import mcp_tool_descriptors

    with flags(notify_user=False):
        assert "notify_user" in catalog.hidden_tools()
        assert "notify_user" not in catalog.build_tool_catalog()
        text, _ = asyncio.run(find_tools({"names": ["notify_user"]}))
        assert "notify_user" not in json.dumps(json.loads(text).get("loaded") or [])
        assert "notify_user" not in {d["name"] for d in mcp_tool_descriptors()}
        out, _ = asyncio.run(notify_user({"message": "Hello"}))
        assert "switched off" in json.loads(out)["error"]
    assert _rows() == [] and owner.phone.pushes == []


def test_with_the_flag_on_notify_user_is_offered():
    from backend.ai.tools import catalog
    from backend.mcp.adapter import mcp_tool_descriptors

    assert "notify_user" not in catalog.hidden_tools()
    assert "notify_user" in catalog.build_tool_catalog()
    assert "notify_user" in {d["name"] for d in mcp_tool_descriptors()}


def test_notify_user_asks_by_default_and_has_no_title_or_channel():
    from backend.ai.tools import TOOL_SCHEMAS
    from backend.services import tool_permissions_v2 as perms

    assert perms.seed_level("notify_user") == "needs_approval"
    (schema,) = [t["input_schema"] for t in TOOL_SCHEMAS if t["name"] == "notify_user"]
    assert set(schema["properties"]) == {"message", "artifact_id"}
    assert schema["required"] == ["message"]


def test_a_run_records_each_chosen_available_channel(owner, monkeypatch):
    from backend.ai import run_context

    monkeypatch.setattr(notify_routes, "available_channel_ids", lambda: {"phone_push"})
    token = run_context.begin()
    try:
        run_context.observe("notify_user", {"message": "Hello"})
        assert run_context.collected() == {"connectors": ["phone_push"]}
    finally:
        run_context.reset(token)


def test_a_report_nobody_got_is_tried_again_in_the_same_turn(owner, report):
    _choose(["telegram"])
    owner.telegram.result = {"sent": 0}
    first = _send("Spending up 5.8%", report["id"])
    assert first["ok"] is False

    owner.telegram.result = {"sent": 1}
    second = _send("Spending up 5.8%", report["id"])

    assert second["ok"] is True
    assert second["delivered"] == {"telegram": {"sent": 1}}
    assert len(owner.telegram.docs) == 2


def test_an_unreadable_connector_list_keeps_the_in_app_row(owner, monkeypatch):
    def boom():
        raise RuntimeError("connectors unreadable")

    monkeypatch.setattr(notify_routes, "available_channel_ids", boom)

    result = _send("Hello")

    assert result["delivered"] == {
        "telegram": {"skipped": "not_set_up"},
        "phone_push": {"skipped": "not_set_up"},
    }
    assert (result["ok"], result["in_app_only"]) == (True, True)
    assert len(_rows()) == 1
    assert owner.phone.pushes == [] and owner.telegram.texts == []


@pytest.mark.parametrize("message", ["", "   \n"])
def test_a_blank_message_without_a_report_is_refused(owner, message):
    from backend.ai.tools.notifications import notify_user

    out, _ = asyncio.run(notify_user({"message": message}))

    assert "message" in json.loads(out)["error"]
    assert _rows() == []
    assert owner.phone.pushes == [] and owner.telegram.texts == []


def test_a_failed_in_app_row_frees_the_report_for_a_retry(owner, report, monkeypatch):
    from backend.db import NotificationLogStore

    real_append = NotificationLogStore.append
    calls = {"n": 0}

    def flaky(self, row):
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("notification log unwritable")
        return real_append(self, row)

    monkeypatch.setattr(NotificationLogStore, "append", flaky)
    with pytest.raises(RuntimeError):
        _send("Spending up 5.8%", report["id"])

    second = _send("Spending up 5.8%", report["id"])

    assert second["ok"] is True
    assert "all" not in second["delivered"]
    assert len(owner.telegram.docs) == 1 and len(owner.phone.pushes) == 1


# --- a message sent to a named channel is copied to the iPhone -------------------------------


def _tool(name, **args):
    from backend.ai.tools import notifications

    body, _ = asyncio.run(getattr(notifications, name)(args))
    return json.loads(body)


@pytest.fixture
def webhook(owner, monkeypatch):
    sent: list[str] = []

    async def _hook(message):
        sent.append(message)
        return {"sent": 1}

    channels.register_channel("webhook", _hook)
    monkeypatch.setattr(
        notify_routes, "available_channel_ids", lambda: {"telegram", "webhook", "phone_push"}
    )
    return sent


def test_a_telegram_message_is_copied_to_the_phone(owner):
    result = _tool("telegram_send_message", message="Rent is due Friday.")
    assert owner.telegram.texts == ["Rent is due Friday."]
    [push] = owner.phone.pushes
    [row] = _rows()
    assert (push.message, push.title) == ("Rent is due Friday.", "Lucius")
    assert push.open == {"screen": "message", "signal_id": row["id"], "session_id": "s1"}
    assert result["ok"] is True and result["copied_to_iphone"] is True


def test_the_same_message_to_telegram_and_webhook_is_one_push(owner, webhook):
    _tool("telegram_send_message", message="Rent is due Friday.")
    _tool("webhook_send_message", message="Rent is due Friday. ")
    assert len(owner.telegram.texts) == len(webhook) == 1
    assert len(owner.phone.pushes) == 1 and len(_rows()) == 1


def test_two_different_messages_are_two_pushes(owner):
    _tool("telegram_send_message", message="Rent is due Friday.")
    _tool("telegram_send_message", message="ACME reports tomorrow.")
    assert len(owner.phone.pushes) == 2


def test_notify_user_then_telegram_is_one_push(owner):
    _tool("notify_user", message="Rent is due Friday.")
    _tool("telegram_send_message", message="Rent is due Friday.")
    assert len(owner.phone.pushes) == 1


def test_a_report_sent_on_telegram_is_copied_once_and_opens_from_its_row(owner, report):
    _tool("telegram_send_message", message="Your report.", artifact_id=report["id"])
    _tool("telegram_send_message", message="Your report, again.", artifact_id=report["id"])
    assert len(owner.telegram.docs) == 1 and len(owner.phone.pushes) == 1
    assert _rows()[0]["artifact_id"] == report["id"]


def test_the_phone_unticked_gets_no_copy(owner):
    _choose(["telegram"])
    result = _tool("telegram_send_message", message="Rent is due Friday.")
    assert owner.phone.pushes == [] and _rows() == []
    assert "copied_to_iphone" not in result


def test_a_phone_that_is_not_paired_gets_no_copy(owner, monkeypatch):
    monkeypatch.setattr(notify_routes, "available_channel_ids", lambda: {"telegram"})
    _tool("telegram_send_message", message="Rent is due Friday.")
    assert owner.phone.pushes == [] and _rows() == []


def test_a_failed_copy_never_fails_the_telegram_send(owner, monkeypatch):
    from backend.services import owner_message

    def _boom(*_args):
        raise RuntimeError("locked")

    monkeypatch.setattr(owner_message, "_in_app_row", _boom)
    result = _tool("telegram_send_message", message="Rent is due Friday.")
    assert owner.telegram.texts == ["Rent is due Friday."]
    assert result["ok"] is True and "copied_to_iphone" not in result


def test_telegram_down_still_reports_the_failure_but_the_phone_gets_it(owner):
    owner.telegram.result = {"sent": 0}
    result = _tool("telegram_send_message", message="Rent is due Friday.")
    assert result["ok"] is False and result["copied_to_iphone"] is True
    _tool("telegram_send_message", message="Rent is due Friday.")
    assert len(owner.phone.pushes) == 1


def test_an_unknown_report_is_not_copied(owner):
    assert "error" in _tool("telegram_send_message", message="Hi", artifact_id="nope")
    assert owner.phone.pushes == []


def test_with_the_flag_off_telegram_is_not_copied(owner):
    with flags(notify_user=False):
        result = _tool("telegram_send_message", message="Rent is due Friday.")
    assert owner.phone.pushes == [] and _rows() == []
    assert result == {"ok": True, "delivered": {"telegram": {"sent": 1}}}
