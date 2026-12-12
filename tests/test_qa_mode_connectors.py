"""An isolated QA run (ONW_QA_MODE) never starts a chat connector.

A scratch copy of a real book carries its connector settings, so a QA server that started the
Telegram bot long-polled the owner's bot beside the live server: Telegram allows one poller, the
two kept terminating each other's getUpdates, and a message could land on the copy instead.
"""

import asyncio
from types import SimpleNamespace

from backend import main
from backend.core import config


def _run(qa_mode: bool, monkeypatch) -> list[str]:
    monkeypatch.setattr(config, "get_settings", lambda: SimpleNamespace(onw_qa_mode=qa_mode))
    started: list[str] = []

    async def start() -> None:
        started.append("telegram")

    asyncio.run(main._start_connector("telegram", start))
    return started


def test_a_qa_run_starts_no_connector(monkeypatch):
    assert _run(True, monkeypatch) == []


def test_a_normal_run_starts_its_connectors(monkeypatch):
    assert _run(False, monkeypatch) == ["telegram"]
