"""Regression tests for the chat-suggestions master switch.

Covers:
  - profile.chat_suggestions_enabled defaults to False (each chip set costs a model call)
  - PUT /api/profile persists the flag both ways (round-trip)
  - POST /api/chat/suggestions short-circuits to {suggestions: []} when OFF,
    WITHOUT calling the model (proves no Haiku cost is incurred)
  - POST /api/chat/suggestions still reaches the generator when ON
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api import chat_suggestions as cs
from backend.api.profile import router as profile_router


@pytest.fixture
def client(monkeypatch, tmp_path):
    """TestClient over a fresh (DB-isolated-by-conftest) profile row with the starter cache
    reset (no live data). Profile READ (services.profile) and WRITE (services.budgets.
    write_profile_raw, the single authoritative write path) both resolve the same DB-backed
    ProfileStore (Wave 5, JSON->DB) now, and conftest's autouse fixture already resets that
    row to {} before every test — no monkeypatch needed."""
    cs._STARTER_CACHE["value"] = None
    cs._STARTER_CACHE["at"] = 0.0

    app = FastAPI()
    app.include_router(profile_router)
    app.include_router(cs.router)
    return TestClient(app)


def test_default_is_off(client):
    """A fresh profile reports the chip switch OFF."""
    body = client.get("/api/profile").json()
    assert body["chat_suggestions_enabled"] is False


def test_a_fresh_profile_calls_no_model(client, monkeypatch):
    """Never touched the switch → no starter generation, no model call."""
    called: list[int] = []

    async def fake_generate(*_a, **_k):
        called.append(1)
        return ["should not be reached"]

    monkeypatch.setattr(cs, "_generate", fake_generate)
    r = client.post("/api/chat/suggestions", json={})
    assert r.json() == {"suggestions": []}
    assert called == []


def test_screen_awareness_default_starts_off_and_round_trips(client):
    # An unset key is off: the app reads anything but an explicit True that way.
    assert client.get("/api/profile").json().get("screen_awareness_default", False) is False

    r = client.put("/api/profile", json={"screen_awareness_default": True})
    assert r.status_code == 200
    assert r.json()["profile"]["screen_awareness_default"] is True
    assert client.get("/api/profile").json()["screen_awareness_default"] is True


def test_toggle_round_trips(client):
    """PUT False persists and reads back; PUT True restores."""
    r = client.put("/api/profile", json={"chat_suggestions_enabled": False})
    assert r.status_code == 200
    assert r.json()["profile"]["chat_suggestions_enabled"] is False
    assert client.get("/api/profile").json()["chat_suggestions_enabled"] is False

    client.put("/api/profile", json={"chat_suggestions_enabled": True})
    assert client.get("/api/profile").json()["chat_suggestions_enabled"] is True


def test_partial_update_does_not_clobber_flag(client):
    """An unrelated profile PUT leaves the (disabled) flag intact."""
    client.put("/api/profile", json={"chat_suggestions_enabled": False})
    client.put("/api/profile", json={"risk_tolerance": "aggressive"})
    body = client.get("/api/profile").json()
    assert body["chat_suggestions_enabled"] is False
    assert body["risk_tolerance"] == "aggressive"


def test_disabled_short_circuits_without_model_call(client, monkeypatch):
    """OFF → {suggestions: []} and the generator is never invoked."""
    called: list[int] = []

    async def fake_generate(*_a, **_k):
        called.append(1)
        return ["should not be reached"]

    monkeypatch.setattr(cs, "_generate", fake_generate)
    client.put("/api/profile", json={"chat_suggestions_enabled": False})

    r = client.post("/api/chat/suggestions", json={})
    assert r.status_code == 200
    assert r.json() == {"suggestions": []}
    assert called == []  # gate returned before any model/context work


def test_enabled_reaches_generator(client, monkeypatch):
    """ON + no session → starter mode calls the generator."""
    called: list[int] = []

    async def fake_generate(*_a, **_k):
        called.append(1)
        return ["s1", "s2"]

    monkeypatch.setattr(cs, "_generate", fake_generate)
    monkeypatch.setattr(cs, "_starter_context", lambda: "ctx")
    client.put("/api/profile", json={"chat_suggestions_enabled": True})

    r = client.post("/api/chat/suggestions", json={})
    assert r.status_code == 200
    assert r.json() == {"suggestions": ["s1", "s2"]}
    assert called == [1]


# ── How many ─────────────────────────────────────────────────────────────────


def _answering(monkeypatch, module, seen):
    """A finished exchange, and a model that always offers four."""
    history = [
        {"role": "user", "content": "How is my budget?"},
        {"role": "assistant", "content": "On track."},
    ]

    async def four(prompt, schema, *, system, **_k):
        seen.append(system)
        return schema(suggestions=["one", "two", "three", "four"])

    monkeypatch.setattr(module.assistant, "_load_session", lambda _sid: history)
    monkeypatch.setattr(module, "complete_model", four)


def test_a_reply_gets_one_suggestion_until_asked_for_more(client, monkeypatch):
    seen: list[str] = []
    _answering(monkeypatch, cs, seen)
    assert client.get("/api/profile").json()["chat_suggestions_count"] == 1
    client.put("/api/profile", json={"chat_suggestions_enabled": True})

    r = client.post("/api/chat/suggestions", json={"session_id": "s"})
    assert r.json() == {"suggestions": ["one"]}
    assert "exactly 1 short reply" in seen[-1]

    client.put("/api/profile", json={"chat_suggestions_count": 3})
    r = client.post("/api/chat/suggestions", json={"session_id": "s"})
    assert r.json() == {"suggestions": ["one", "two", "three"]}
    assert "exactly 3 short replies" in seen[-1]
    assert "2-4" not in seen[-1]


def test_the_count_is_one_to_three(client):
    for count in (0, 4):
        assert client.put("/api/profile", json={"chat_suggestions_count": count}).status_code == 422


def test_a_chat_app_gets_the_same_number(client, monkeypatch):
    import asyncio

    from backend.ai import chat_suggestions as ai_cs

    seen: list[str] = []
    _answering(monkeypatch, ai_cs, seen)
    assert asyncio.run(ai_cs.followup_suggestions("s")) == ["one"]
    client.put("/api/profile", json={"chat_suggestions_count": 2})
    assert asyncio.run(ai_cs.followup_suggestions("s")) == ["one", "two"]
