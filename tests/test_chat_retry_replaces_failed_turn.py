"""Retry replaces the failed turn's user message; it never persists a second copy.

Persona QA round 5: after Retry the same user message sat in the transcript twice
(session_messages ids 8 and 9, identical) and rendered twice on reload.
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import backend.ai.assistant as assistant
import backend.ai.live_sessions as live_sessions
import backend.ai.turns as turns
import backend.api.chat as chat_mod

SID = "retry-sess"
ASKED = {"role": "user", "content": "add my accounts"}
GOOD_TURN = [
    {"role": "user", "content": "hello"},
    {"role": "assistant", "content": [{"type": "text", "text": "hi there"}]},
]
TOOL_WORK = [
    {"role": "assistant", "content": [{"type": "tool_use", "id": "t1", "name": "x", "input": {}}]},
    {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "t1", "content": "ok"}]},
]


@pytest.fixture(autouse=True)
def _isolate(monkeypatch):
    monkeypatch.setattr("backend.ai.conversation.build_system_prompt", lambda **_kwargs: "SYS")
    live_sessions._reset_for_tests()
    assistant.SESSIONS.pop(SID, None)
    turns.set_inline_for_tests(True)
    yield
    assistant.SESSIONS.pop(SID, None)
    live_sessions._reset_for_tests()
    turns.set_inline_for_tests(False)
    turns._turns.clear()
    turns._by_session.clear()


def _kept(session_id: str) -> list[dict]:
    return [{"role": m["role"], "content": m["content"]} for m in assistant.SESSIONS[session_id]]


def _seed(history: list[dict], status: str = "error") -> None:
    assistant.SESSIONS[SID] = [dict(m) for m in history]
    assistant.upsert_session_meta(SID, last_turn_status=status, last_turn_error="boom")


def test_a_failed_turn_with_no_tool_work_is_dropped():
    _seed([*GOOD_TURN, ASKED])
    assert assistant.discard_failed_turn(SID, "add my accounts") is True
    assert _kept(SID) == GOOD_TURN


def test_a_partial_text_reply_of_the_failed_turn_goes_with_it():
    partial = {"role": "assistant", "content": [{"type": "text", "text": "Let me"}]}
    _seed([*GOOD_TURN, ASKED, partial])
    assert assistant.discard_failed_turn(SID, "add my accounts") is True
    assert _kept(SID) == GOOD_TURN


def test_a_user_message_with_an_attachment_matches_on_the_typed_words():
    asked = {
        "role": "user",
        "content": [
            {"type": "attachment_ref", "attachment_id": "a1"},
            {"type": "text", "text": "add my accounts"},
        ],
    }
    _seed([asked])
    assert assistant.discard_failed_turn(SID, "add my accounts") is True
    assert _kept(SID) == []


def test_a_failed_turn_that_ran_tools_keeps_its_history():
    _seed([ASKED, *TOOL_WORK])
    assert assistant.discard_failed_turn(SID, "add my accounts") is False
    assert len(assistant.SESSIONS[SID]) == 3


def test_a_different_message_is_never_dropped():
    _seed([*GOOD_TURN, ASKED])
    assert assistant.discard_failed_turn(SID, "something else") is False
    assert len(assistant.SESSIONS[SID]) == 3


def test_a_turn_that_succeeded_is_never_dropped():
    _seed([*GOOD_TURN, ASKED], status="ok")
    assert assistant.discard_failed_turn(SID, "add my accounts") is False
    assert len(assistant.SESSIONS[SID]) == 3


def _post(retry: bool, seen: list[list[dict]], monkeypatch) -> None:
    async def fake_run(session_id, new_messages, system, model=None, effort="medium", **kw):
        history = assistant.SESSIONS[session_id]
        history.extend(new_messages)
        seen.append([dict(m) for m in history])
        yield {"type": "turn_done", "usage": {}}

    monkeypatch.setattr(assistant, "run", fake_run)
    app = FastAPI()
    app.include_router(chat_mod.router)
    res = TestClient(app).post(
        "/api/chat",
        json={
            "session_id": SID,
            "messages": [{"role": "user", "content": "add my accounts"}],
            "retry": retry,
        },
    )
    assert res.status_code == 202


def test_a_retried_post_leaves_exactly_one_copy_of_the_message(monkeypatch):
    _seed([*GOOD_TURN, ASKED])
    seen: list[list[dict]] = []
    _post(True, seen, monkeypatch)
    assert [m["content"] for m in seen[0]].count("add my accounts") == 1


def test_a_plain_post_still_appends(monkeypatch):
    _seed([*GOOD_TURN, ASKED])
    seen: list[list[dict]] = []
    _post(False, seen, monkeypatch)
    assert [m["content"] for m in seen[0]].count("add my accounts") == 2


def test_retrying_the_newest_of_two_unanswered_messages_drops_only_that_one():
    # Two sends failed back to back: unanswered messages share one turn, which starts at the
    # OLDER one, so matching only the turn's first message left the retried words stored twice.
    first = {"role": "user", "content": "first try"}
    second = {"role": "user", "content": "second try"}
    _seed([*GOOD_TURN, first, second])
    assert assistant.discard_failed_turn(SID, "second try") is True
    assert _kept(SID) == [*GOOD_TURN, first]


def test_retrying_words_that_are_not_the_newest_message_drops_nothing():
    first = {"role": "user", "content": "first try"}
    second = {"role": "user", "content": "second try"}
    _seed([first, second])
    assert assistant.discard_failed_turn(SID, "first try") is False
    assert _kept(SID) == [first, second]


# ── An Automation run's own opening ──────────────────────────────────────────


@pytest.fixture
def failed_run(db_isolated, monkeypatch):
    """A run whose first turn failed before any reply, with a fake model that then answers.
    Returns the run, what the model was given, and a function that taps Retry."""
    from backend.ai.automation_runner_adapter import materialize_automation_session
    from backend.db.automation_run_store import AutomationRunStore
    from backend.db.automation_store import AutomationStore

    automation = AutomationStore().create(
        {
            "name": "Daily briefing",
            "instructions": "Brief me on my money",
            "trigger": {"kind": "manual"},
            "execution": {"kind": "lucius"},
        }
    )
    run = AutomationRunStore().start(
        {
            "automation_id": automation["id"],
            "session_id": SID,
            "stats": {"lifecycle_finalized": True},
        }
    )
    # A run's opening is written before its row says it started; with it, this reads as legacy.
    unstarted = {key: value for key, value in run.items() if key != "started_at"}
    materialize_automation_session(unstarted, automation)
    AutomationRunStore().transition(run["id"], {"running"}, "failed", {"error": "boom"})
    assistant.upsert_session_meta(SID, last_turn_status="error", last_turn_error="boom")
    calls: list[tuple[list, list]] = []

    async def fake_run(session_id, new_messages, system, **kw):
        history = assistant.SESSIONS[session_id]
        history.extend(new_messages)
        calls.append((list(new_messages), [dict(m) for m in history]))
        history.append({"role": "assistant", "content": [{"type": "text", "text": "Done"}]})
        yield {"type": "text_delta", "text": "Done"}
        yield {"type": "turn_done", "usage": {}}

    monkeypatch.setattr(assistant, "run", fake_run)
    app = FastAPI()
    app.include_router(chat_mod.router)

    def tap_retry(text: str = "Brief me on my money") -> None:
        res = TestClient(app).post(
            "/api/chat",
            json={
                "session_id": SID,
                "messages": [{"role": "user", "content": text}],
                "retry": True,
                "client_message_id": "m1",
            },
        )
        assert res.status_code == 202

    return run, calls, tap_retry


def _run_status(run: dict) -> str:
    from backend.db.automation_run_store import AutomationRunStore

    return AutomationRunStore().find_by_id(run["id"])["status"]


def test_retrying_a_failed_run_answers_its_own_opening_again(failed_run):
    run, calls, tap_retry = failed_run
    opening = assistant.SESSIONS[SID][0]["content"]
    tap_retry()
    assert [(new, [m["content"] for m in seen]) for new, seen in calls] == [([], [opening])]
    assert _run_status(run) == "completed"


def test_a_partial_reply_of_the_failed_run_is_dropped_but_the_opening_stays(failed_run):
    _run, calls, tap_retry = failed_run
    partial = {"role": "assistant", "content": [{"type": "text", "text": "Let me"}]}
    assistant.SESSIONS[SID].append(partial)
    tap_retry()
    assert len(calls[0][1]) == 1


def test_a_run_an_earlier_retry_emptied_can_be_retried(failed_run):
    run, calls, tap_retry = failed_run
    assistant.SESSIONS[SID] = []
    assistant.save_session_durable(SID, [])
    tap_retry()
    new, seen = calls[0]
    assert new == [] and len(seen) == 1
    assert "<turn_context>" in str(seen[0]["content"])
    assert _run_status(run) == "completed"


def test_retrying_a_follow_up_in_a_run_still_replaces_only_that_message(failed_run):
    _run, calls, tap_retry = failed_run
    answered = {"role": "assistant", "content": [{"type": "text", "text": "All good"}]}
    assistant.SESSIONS[SID] += [answered, {"role": "user", "content": "and my cards?"}]
    tap_retry("and my cards?")
    new, seen = calls[0]
    assert [m["content"] for m in new] == ["and my cards?"]
    assert len(seen) == 3


def test_startup_gives_an_emptied_run_its_opening_back_so_retry_has_words_to_send(failed_run):
    from backend.ai.automation_runner_adapter import restore_emptied_runs
    from backend.db.automation_run_store import AutomationRunStore

    run, calls, tap_retry = failed_run
    assert restore_emptied_runs() == 0  # a run that failed for another reason is not touched
    error = "Automation conversation transcript is missing or empty"
    AutomationRunStore().patch(run["id"], {"failed"}, {"error": error})
    assistant.SESSIONS[SID] = []
    assistant.save_session_durable(SID, [])

    assert restore_emptied_runs() == 1
    assert restore_emptied_runs() == 0
    shown = [m for m in assistant.rehydrate_messages(SID) if m["role"] == "user"]
    assert len(shown) == 1
    tap_retry()
    assert calls[0][0] == [] and len(calls[0][1]) == 1
    assert _run_status(run) == "completed"
