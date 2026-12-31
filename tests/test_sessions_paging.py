"""``GET /api/sessions`` paging: keyset cursor, ``q``, ``kind``, per-page run status, and the
legacy list (no params) left exactly as it was."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import backend.ai.assistant as assistant
import backend.api.chat as chat_mod
from backend.db.session_store import SessionStore


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(chat_mod.router)
    return TestClient(app)


def _seed(session_id: str, minute: int, **kwargs) -> None:
    assistant.upsert_session_meta(session_id, message_count=2, **kwargs)
    SessionStore().upsert_meta(session_id, {"updated_at": f"2026-10-03T08:{minute:02d}:00+00:00"})


def _ids(response) -> list[str]:
    return [row["id"] for row in response.json()["items"]]


def _walk(client, **params) -> list[str]:
    seen: list[str] = []
    cursor = None
    while True:
        query = {**params, **({"before": cursor} if cursor else {})}
        body = client.get("/api/sessions", params=query).json()
        seen += [row["id"] for row in body["items"]]
        cursor = body["next_cursor"]
        if not cursor:
            return seen


def test_legacy_shape_is_a_plain_newest_first_list(client):
    for i in range(3):
        _seed(f"s{i}", i)
    body = client.get("/api/sessions").json()
    assert isinstance(body, list)
    assert [row["id"] for row in body] == ["s2", "s1", "s0"]


def test_pages_cover_every_row_once_in_legacy_order(client):
    for i in range(7):
        _seed(f"s{i}", i)
    first = client.get("/api/sessions", params={"limit": 3}).json()
    assert [r["id"] for r in first["items"]] == ["s6", "s5", "s4"]
    assert first["total"] == 7 and first["next_cursor"]
    assert _walk(client, limit=3) == [r["id"] for r in client.get("/api/sessions").json()]
    last = client.get("/api/sessions", params={"limit": 7}).json()
    assert last["next_cursor"] is None


def test_equal_timestamps_still_page_without_gaps_or_repeats(client):
    for i in range(5):
        _seed(f"s{i}", 1)
    assert sorted(_walk(client, limit=2)) == [f"s{i}" for i in range(5)]


def test_cursor_is_stable_when_a_row_updates_between_pages(client):
    for i in range(6):
        _seed(f"s{i}", i)
    first = client.get("/api/sessions", params={"limit": 2}).json()
    _seed("s0", 30)  # the oldest row gains a message and jumps to the top
    rest = client.get("/api/sessions", params={"limit": 10, "before": first["next_cursor"]})
    assert _ids(rest) == ["s3", "s2", "s1"]  # nothing repeated, nothing older skipped


def test_q_matches_titles_case_insensitively_and_literally(client):
    _seed("a", 1, title="Budget review")
    _seed("b", 2, title="Trip to Lisbon")
    _seed("c", 3, title="100% sure_thing")
    assert _ids(client.get("/api/sessions", params={"limit": 10, "q": "BUDGET"})) == ["a"]
    assert _ids(client.get("/api/sessions", params={"limit": 10, "q": "%"})) == ["c"]
    hit = client.get("/api/sessions", params={"limit": 10, "q": "lis"}).json()
    assert hit["total"] == 1


@pytest.mark.parametrize(
    "kind, expected",
    [
        ("chat", {"plain", "chat-origin"}),
        ("automation", {"run"}),
        ("capture", {"cap"}),
        ("channel", {"tg"}),
    ],
)
def test_kind_filters_the_way_the_clients_derive_it(client, kind, expected):
    _seed("plain", 1)
    _seed("chat-origin", 2, origin="chat")
    _seed("run", 3, source="automation")
    _seed("cap", 4, origin="notification")
    _seed("tg", 5, channel="telegram")
    body = client.get("/api/sessions", params={"limit": 10, "kind": kind}).json()
    assert {row["id"] for row in body["items"]} == expected
    assert body["total"] == len(expected)


def test_internal_sessions_never_page_in(client):
    _seed("scheduled-nightly", 1)
    _seed("visible", 2)
    assert _ids(client.get("/api/sessions", params={"limit": 10})) == ["visible"]


def test_run_status_is_looked_up_for_returned_rows_only(client, monkeypatch):
    from backend.services.automations import activity

    asked: list[list[str]] = []

    def fake(session_ids=None):
        asked.append(list(session_ids))
        return {"s2": "failed", "s0": "completed"}

    monkeypatch.setattr(activity, "run_status_by_session", fake)
    for i in range(3):
        _seed(f"s{i}", i)
    items = client.get("/api/sessions", params={"limit": 2}).json()["items"]
    assert asked == [["s2", "s1"]]
    assert items[0]["run_status"] == "failed" and "run_status" not in items[1]


def test_run_status_store_read_is_narrowed_in_sql(db_isolated):
    from backend.db.automation_run_store import AutomationRunStore
    from backend.services.automations.activity import run_status_by_session

    store = AutomationRunStore()
    store.start({"automation_id": "a1", "session_id": "s-one", "status": "running"})
    store.start({"automation_id": "a1", "session_id": "s-two", "status": "running"})
    assert run_status_by_session(["s-one"]) == {"s-one": "running"}
    assert run_status_by_session() == {"s-one": "running", "s-two": "running"}


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 201},
        {"limit": 5, "kind": "bogus"},
        {"limit": 5, "before": "garbage"},
        {"q": "x"},
        {"kind": "chat"},
    ],
)
def test_bad_params_are_refused(client, params):
    assert client.get("/api/sessions", params=params).status_code == 422


def test_summary_returns_one_row_with_run_status(client, monkeypatch):
    from backend.services.automations import activity

    monkeypatch.setattr(activity, "run_status_by_session", lambda ids=None: {"s1": "failed"})
    _seed("s1", 1, title="One")
    row = client.get("/api/sessions/s1/summary").json()
    assert row["title"] == "One" and row["run_status"] == "failed"
    assert client.get("/api/sessions/nope/summary").status_code == 404
    _seed("scheduled-x", 2)
    assert client.get("/api/sessions/scheduled-x/summary").status_code == 404


def test_a_session_write_announces_the_sessions_domain(monkeypatch):
    from backend.core import data_events

    seen: list = []
    monkeypatch.setattr(data_events, "publish", lambda domains: seen.append(tuple(domains)))
    _seed("s1", 1)
    SessionStore().mark_read(["s1"], at="2026-10-03T09:00:00+00:00")
    SessionStore().delete("s1")
    assert seen.count(("sessions",)) >= 3
