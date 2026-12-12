"""The SQLite write-ahead log is bounded: capped after a checkpoint and truncated on a schedule.

Incident 2026-12-11: a hosted agent's WAL reached 3 GB beside a 450 MB database because a
long-lived reader kept every checkpoint from recycling it.
"""

from __future__ import annotations

import sqlite3

import pytest

from backend.db import engine as eng

MB = 1024 * 1024


@pytest.fixture
def file_engine(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'onw.db'}"
    monkeypatch.setenv("ONW_DATABASE_URL", url)
    eng.dispose_engine()
    engine = eng.get_engine()
    raw = engine.raw_connection()
    raw.cursor().execute("CREATE TABLE t (id INTEGER PRIMARY KEY, blob BLOB)")
    raw.commit()
    raw.close()
    yield engine, tmp_path / "onw.db"
    eng.dispose_engine()


def _write(engine, rows: int) -> None:
    raw = engine.raw_connection()
    try:
        cur = raw.cursor()
        for _ in range(rows):
            cur.execute("INSERT INTO t (blob) VALUES (?)", (b"x" * 100_000,))
            raw.commit()
    finally:
        raw.close()


def test_every_connection_carries_the_wal_size_limit(file_engine):
    engine, _ = file_engine
    raw = engine.raw_connection()
    try:
        assert raw.cursor().execute("PRAGMA journal_size_limit").fetchone()[0] == 64 * MB
    finally:
        raw.close()


def test_wal_returns_under_the_cap_once_the_reader_is_released(file_engine):
    engine, db = file_engine
    wal = db.with_name("onw.db-wal")
    reader = sqlite3.connect(db)
    reader.execute("BEGIN")
    reader.execute(
        "SELECT count(*) FROM t"
    ).fetchone()  # pins a snapshot: no checkpoint can pass it

    _write(engine, 60)  # ~6 MB of frames the pinned reader keeps from being recycled
    assert wal.stat().st_size > 4 * MB

    assert eng.checkpoint_wal(attempts=2, retry_delay_s=0) is False  # busy: reader still open
    assert wal.stat().st_size > 4 * MB

    reader.rollback()
    reader.close()

    assert eng.checkpoint_wal(attempts=2, retry_delay_s=0) is True
    assert wal.stat().st_size <= eng.WAL_SIZE_LIMIT_BYTES
    assert wal.stat().st_size == 0


def test_busy_checkpoint_is_retried_until_the_reader_leaves(file_engine, monkeypatch):
    engine, db = file_engine
    reader = sqlite3.connect(db)
    reader.execute("BEGIN")
    reader.execute("SELECT count(*) FROM t").fetchone()
    _write(engine, 5)
    sleeps = []

    def release_on_first_wait(seconds):
        sleeps.append(seconds)
        reader.rollback()

    monkeypatch.setattr(eng.time, "sleep", release_on_first_wait)

    assert eng.checkpoint_wal(attempts=3, retry_delay_s=7) is True
    assert sleeps == [7]
    reader.close()


def test_checkpoint_is_a_noop_off_sqlite(monkeypatch):
    monkeypatch.setenv("ONW_DATABASE_URL", "postgresql+psycopg://u:p@h/db")
    assert eng.checkpoint_wal() is False
