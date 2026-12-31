"""With flag ``notify_user`` on, a run reads the shipped "message me" wording as notify_user —
and nothing stored is rewritten (docs/superpowers/specs/2026-12-15-notify-user-design.md)."""

from __future__ import annotations

import copy

import pytest

import backend.ai.automation_runner_adapter as adapter
from backend.ai import assistant
from backend.services.automations import notify_wording
from backend.services.automations.notify_wording import allowed, instructions
from tests.flags import flags

OLD = "Send it on Telegram, or by webhook if that's what I use; if I have neither, show it here."
NEW = "Send it to me wherever I've chosen to hear from you; if I haven't set that up, show it here."
SHIPPED = {
    "src": "Open Net Worth",
    "desc": "Message you on your own Telegram or webhook.",
    "tools": ["telegram_send_message", "webhook_send_message"],
}
OPTION_EXPIRY = {
    "src": "Open Net Worth",
    "desc": "Expire elapsed option contracts and send ITM reminders.",
    "tools": ["update_option", "telegram_send_message", "webhook_send_message"],
}
REMINDER = {
    "src": "Open Net Worth",
    "desc": "Send the reminder for Rent.",
    "capability": "notify",
    "tools": ["notify"],
}


def test_a_shipped_briefing_reads_the_new_sentence():
    assert instructions(f"Run the briefing. {OLD}") == f"Run the briefing. {NEW}"


def test_an_edited_automation_reads_as_written():
    edited = "Run the briefing. Send it on Telegram only, please."
    assert instructions(edited) == edited
    assert instructions("") == ""


def test_the_vest_coupon_option_and_reminder_sentences_read_notify_user():
    vest = (
        "Otherwise call telegram_send_message or webhook_send_message (whichever is available) "
        "once with each vest date"
    )
    assert instructions(vest) == "Otherwise call notify_user once with each vest date"
    option = (
        "message the user once (via telegram_send_message or webhook_send_message, whichever "
        "is configured) with the count"
    )
    assert instructions(option) == "message the user once (via notify_user) with the count"
    reminder = (
        "Send this message to the user through all registered notification channels:\n\n"
        'Reminder: "Rent" is due 2027-01-01 (Flat).'
    )
    assert instructions(reminder) == (
        'Send this message to the user with notify_user:\n\nReminder: "Rent" is due 2027-01-01 (Flat).'
    )


def test_the_shipped_permission_also_allows_notify_user():
    assert set(allowed([SHIPPED])[0]["tools"]) == {
        "telegram_send_message",
        "webhook_send_message",
        "notify_user",
    }
    assert set(allowed([OPTION_EXPIRY])[0]["tools"]) == {
        "update_option",
        "telegram_send_message",
        "webhook_send_message",
        "notify_user",
    }


def test_the_shipped_permission_is_not_changed_in_place():
    entries = [copy.deepcopy(SHIPPED)]
    allowed(entries)
    assert entries == [SHIPPED]


def test_a_permission_the_owner_changed_is_left_alone():
    own = {**SHIPPED, "tools": ["telegram_send_message"]}
    other_source = {**SHIPPED, "src": "Me"}
    assert allowed([own, other_source]) == [own, other_source]


def test_a_reminder_already_set_reads_notify_user():
    text = "Send this message to the user through all registered notification channels:\n\nHi"
    assert instructions(text) == "Send this message to the user with notify_user:\n\nHi"
    assert allowed([REMINDER])[0]["tools"] == ["notify_user"]
    assert allowed([REMINDER])[0]["capability"] == "notify"


def test_a_malformed_entry_is_passed_through():
    malformed = [
        "telegram_send_message",
        None,
        {"src": "Open Net Worth"},
        {"src": "Open Net Worth", "tools": "x"},
        {"src": "Open Net Worth", "tools": ["webhook_send_message", None]},
    ]
    assert allowed(malformed) == malformed
    assert allowed([]) == []


def test_the_wording_module_imports_nothing_from_ai():
    import inspect

    assert "backend.ai" not in inspect.getsource(notify_wording)


# ── The adapter ──────────────────────────────────────────────────────────────────────────


def _stored_automation():
    from backend.db.automation_store import AutomationStore

    return AutomationStore().create(
        {
            "name": "Daily briefing",
            "instructions": f"Send me my daily briefing on yesterday. {OLD}",
            "trigger": {"kind": "schedule"},
            "permission_mode": "auto",
            "always_allowed": [dict(SHIPPED)],
        }
    )


async def _run(monkeypatch, automation):
    from backend.db.automation_run_store import AutomationRunStore
    from backend.services.automations.runs import request_for_run

    assistant.SESSIONS.clear()
    run = AutomationRunStore().start(
        {"automation_id": automation["id"], "session_id": f"automation-wording-{automation['id']}"}
    )
    request = request_for_run(automation, run)
    seen: dict = {}

    async def fake_run(_session_id, messages, *_args, **_kwargs):
        seen["messages"] = messages
        yield {"type": "turn_done", "usage": {}}

    real_bind = adapter.bind_automation_approval

    def bind(context):
        seen["allowed"] = set(context.always_allowed_tools)
        return real_bind(context)

    context = assistant.ModelTurnContext(
        model="small-model",
        provider_key="provider-a",
        transport="openai_compatible",
        base_url="https://small.invalid",
        provider=object(),
    )
    monkeypatch.setattr(assistant, "resolve_model_context", lambda *_a, **_k: context)
    monkeypatch.setattr(adapter, "build_system_prompt", lambda **_k: "prompt")
    monkeypatch.setattr(assistant, "run", fake_run)
    monkeypatch.setattr(assistant, "upsert_session_meta", lambda *_a, **_k: None)
    monkeypatch.setattr(adapter, "_persist_automation_history", lambda *_a: None)
    monkeypatch.setattr(adapter, "bind_automation_approval", bind)
    await adapter.automation_runner(request)
    seen["text"] = seen["messages"][0]["content"][0]["text"]
    return seen


@pytest.mark.asyncio
async def test_a_run_with_the_flag_on_is_offered_notify_user_and_the_new_wording(
    db_isolated, monkeypatch
):
    with flags(notify_user=True):
        seen = await _run(monkeypatch, _stored_automation())
    assert seen["text"] == f"Send me my daily briefing on yesterday. {NEW}"
    assert "notify_user" in seen["allowed"]


@pytest.mark.asyncio
async def test_a_run_with_the_flag_off_reads_exactly_what_is_stored(db_isolated, monkeypatch):
    with flags(notify_user=False):
        seen = await _run(monkeypatch, _stored_automation())
    assert seen["text"] == f"Send me my daily briefing on yesterday. {OLD}"
    assert "notify_user" not in seen["allowed"]


@pytest.mark.asyncio
async def test_the_stored_automation_is_never_written(db_isolated, monkeypatch):
    from backend.db.automation_store import AutomationStore

    automation = _stored_automation()
    before = AutomationStore().find_by_id(automation["id"])
    with flags(notify_user=True):
        await _run(monkeypatch, automation)
    after = AutomationStore().find_by_id(automation["id"])
    assert after["instructions"] == before["instructions"]
    assert after["always_allowed"] == before["always_allowed"]
    assert after.get("updated_at") == before.get("updated_at")


def test_reading_twice_changes_nothing_more():
    once_text, once_allowed = instructions(OLD), allowed([SHIPPED, OPTION_EXPIRY, REMINDER])
    assert instructions(once_text) == once_text
    assert allowed(once_allowed) == once_allowed


def test_a_queued_run_opens_with_the_new_wording(db_isolated):
    from backend.db.automation_run_store import AutomationRunStore

    assistant.SESSIONS.clear()
    automation = _stored_automation()
    run = AutomationRunStore().start(
        {"automation_id": automation["id"], "session_id": "automation-wording-queued"}
    )
    run = {key: value for key, value in run.items() if key != "started_at"}  # still queued
    with flags(notify_user=True):
        session_id = adapter.materialize_automation_session(run, automation)
    opening = assistant.load_session_durable(session_id)[0]["content"][0]["text"]
    assert opening == f"Send me my daily briefing on yesterday. {NEW}"


async def _continue(monkeypatch, automation):
    from backend.ai import memory_idle
    from backend.services.automations import runs

    baseline = {"id": "run-resumed", "session_id": "automation-wording-resumed", "steps": []}
    seen: dict = {}
    monkeypatch.setattr(runs, "begin_automation_continuation", lambda _sid: (automation, baseline))
    monkeypatch.setattr(runs, "reconcile_automation_continuation", lambda *_a: None)
    monkeypatch.setattr(runs, "persist_automation_progress", lambda *_a: None)
    monkeypatch.setattr(
        assistant, "load_session_durable", lambda _sid: [{"role": "user", "content": "x"}]
    )
    monkeypatch.setattr(adapter, "_persist_automation_history", lambda *_a: None)
    monkeypatch.setattr(memory_idle, "schedule_extraction", lambda *_a: None)
    real_bind = adapter.bind_automation_approval

    def bind(context):
        seen["allowed"] = set(context.always_allowed_tools)
        return real_bind(context)

    monkeypatch.setattr(adapter, "bind_automation_approval", bind)

    async def source_factory(request):
        seen["text"] = request.instructions

        async def events():
            yield {"type": "turn_done", "usage": {}}

        return events()

    async for _event in adapter._stream_continuation(baseline["session_id"], source_factory):
        pass
    return seen


@pytest.mark.asyncio
async def test_a_run_resumed_after_approval_with_the_flag_on_is_offered_notify_user(
    db_isolated, monkeypatch
):
    automation = _stored_automation()
    with flags(notify_user=True):
        seen = await _continue(monkeypatch, automation)
    assert seen["text"] == f"Send me my daily briefing on yesterday. {NEW}"
    assert "notify_user" in seen["allowed"]


@pytest.mark.asyncio
async def test_a_run_resumed_after_approval_with_the_flag_off_reads_what_is_stored(
    db_isolated, monkeypatch
):
    automation = _stored_automation()
    with flags(notify_user=False):
        seen = await _continue(monkeypatch, automation)
    assert seen["text"] == f"Send me my daily briefing on yesterday. {OLD}"
    assert "notify_user" not in seen["allowed"]


# --- what the screens and Lucius read --------------------------------------------------------


@pytest.fixture
def starter(db_isolated):
    from backend.services.automations.service import apply_automation_change

    return apply_automation_change(
        {
            "op": "create",
            "automation": {
                "name": "Daily briefing",
                "instructions": f"Run the briefing. {OLD}",
                "trigger": {"kind": "manual"},
                "execution": {"kind": "lucius"},
            },
        }
    )


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from backend.main import app

    return TestClient(app)


def _stored(automation_id):
    from backend.db.automation_store import AutomationStore

    return AutomationStore().find_by_id(automation_id)["instructions"]


def _listed(client):
    return client.get("/api/automations").json()["automations"][0]["instructions"]


def test_the_list_shows_the_wording_a_run_uses(client, starter):
    with flags(notify_user=True):
        assert _listed(client) == f"Run the briefing. {NEW}"
    with flags(notify_user=False):
        assert _listed(client) == f"Run the briefing. {OLD}"


async def test_lucius_reads_the_same_wording(starter):
    import json

    from backend.ai.tools.automations import list_automations

    with flags(notify_user=True):
        body, _ = await list_automations({})
    assert json.loads(body)["automations"][0]["instructions"] == f"Run the briefing. {NEW}"


def test_saving_another_field_keeps_the_stored_text(client, starter):
    with flags(notify_user=True):
        saved = client.patch(
            f"/api/automations/{starter['id']}",
            json={"name": "Morning", "instructions": f"Run the briefing. {NEW}"},
        ).json()
    assert (saved["name"], saved["instructions"]) == ("Morning", f"Run the briefing. {NEW}")
    assert _stored(starter["id"]) == f"Run the briefing. {OLD}"


def test_a_real_edit_is_saved_as_written(client, starter):
    edited = f"Run the briefing in French. {NEW}"
    with flags(notify_user=True):
        client.patch(f"/api/automations/{starter['id']}", json={"instructions": edited})
    assert _stored(starter["id"]) == edited


def test_an_approval_card_compares_with_the_wording_on_screen(starter):
    from backend.services.automations.service import preview_automation_updates

    echo = {"id": starter["id"], "instructions": f"Run the briefing. {NEW}"}
    with flags(notify_user=True):
        [same] = preview_automation_updates([echo])
        [changed] = preview_automation_updates([{**echo, "instructions": "Just the news."}])
    assert same["changes"] == {}
    assert changed["changes"]["instructions"]["old"] == f"Run the briefing. {NEW}"
