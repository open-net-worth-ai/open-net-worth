"""``POST /api/chat`` hands the sender's screen language to Lucius's prompt, and names the
onboarding conversation in it. Hermetic: ``assistant.run`` is a scripted fake."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import backend.ai.assistant as assistant
import backend.ai.live_sessions as live_sessions
import backend.ai.turns as turns
import backend.api.chat as chat_mod
from backend.ai.tool_text import ONBOARDING_INIT


@pytest.fixture
def seen(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(
        "backend.ai.conversation.build_system_prompt", lambda **kw: calls.append(kw) or "SYS"
    )

    async def fake_run(session_id, new_messages, system, model=None, effort="medium", **kw):
        yield {"type": "turn_done", "usage": {}}

    monkeypatch.setattr(assistant, "run", fake_run)
    live_sessions._reset_for_tests()
    turns.set_inline_for_tests(True)
    yield calls
    live_sessions._reset_for_tests()
    turns.set_inline_for_tests(False)
    turns._turns.clear()
    turns._by_session.clear()


def _post(**body):
    app = FastAPI()
    app.include_router(chat_mod.router)
    return TestClient(app).post(
        "/api/chat", json={"messages": [{"role": "user", "content": "hi"}], **body}
    )


def test_the_screen_language_reaches_the_prompt(seen):
    assert _post(session_id="s-ru", ui_language="ru").status_code == 202
    assert seen[-1]["screen_language"] == "ru"


def test_an_unknown_or_missing_language_reaches_it_as_none(seen):
    assert _post(session_id="s-fr", ui_language="fr").status_code == 202
    assert _post(session_id="s-none").status_code == 202
    assert [c["screen_language"] for c in seen] == [None, None]


def test_the_onboarding_conversation_is_named_in_the_screen_language(seen, monkeypatch):
    named: list[str] = []
    monkeypatch.setattr(
        chat_mod.session_titles, "name_from_server", lambda _sid, title: named.append(title)
    )
    _post(
        session_id="s-onb",
        ui_language="ru",
        messages=[{"role": "user", "content": ONBOARDING_INIT}],
    )
    assert named == ["Начало работы"]
