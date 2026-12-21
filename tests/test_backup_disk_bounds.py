"""Backups are bounded by disk space, not only days — and visible when they fail.

Incident 2026-12-11 (hosted agent, 10 GB disk): 27 daily zips + pre-migrate copies + a 3 GB WAL
filled the disk, the daily backup had been failing for days with nothing surfacing it, and the
next update had no room for its pre-migrate copy.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from backend.core import disk_space
from backend.core.errors import InsufficientDiskSpaceError
from backend.db.app_config_store import (
    DEFAULT_BACKUP_RETENTION_DAYS,
    HOSTED_BACKUP_RETENTION_DAYS,
    AppConfigStore,
)
from backend.services import backup as backup_service

MB = 1024 * 1024
GB = 1024 * MB
NOW = datetime(2026, 12, 11, 3, 30, tzinfo=timezone.utc)


@pytest.fixture
def isolated(tmp_path, monkeypatch, db_isolated):
    data_dir = tmp_path / "data"
    backups_dir = data_dir / "backups"
    backups_dir.mkdir(parents=True)
    (data_dir / "accounts.json").write_text("[]")
    monkeypatch.setattr(backup_service, "DATA_DIR", data_dir)
    monkeypatch.setattr(backup_service, "BACKUPS_DIR", backups_dir)
    monkeypatch.setattr(backup_service, "_EXCLUDE_DIR_NAMES", {"backups", "checkpoints"})
    return data_dir, backups_dir


def _seed(backups_dir, days_ago: int, size: int) -> str:
    stamp = (NOW - timedelta(days=days_ago)).strftime(backup_service._TIMESTAMP_FMT)
    (backups_dir / f"{stamp}.zip").write_bytes(b"x" * size)
    return stamp


def _disk(monkeypatch, *, total: int, free):
    """A fake filesystem: ``free`` is a number, or a callable of the backups dir's bytes."""
    monkeypatch.setattr(disk_space, "usage", lambda _p: (total, free() if callable(free) else free))


def test_oldest_backups_go_first_when_they_exceed_a_quarter_of_the_disk(isolated, monkeypatch):
    _, backups_dir = isolated
    stamps = [_seed(backups_dir, d, 10 * MB) for d in range(10, 0, -1)]  # oldest first
    _disk(monkeypatch, total=200 * MB, free=150 * MB)  # 25% = 50 MB; 100 MB held

    removed = backup_service._prune_for_space()

    assert removed == stamps[:5]  # down to exactly 50 MB, oldest first
    assert sorted(p.stem for p in backups_dir.glob("*.zip")) == sorted(stamps[5:])


def test_low_free_space_prunes_even_when_backups_are_small(isolated, monkeypatch):
    _, backups_dir = isolated
    stamps = [_seed(backups_dir, d, MB) for d in range(6, 0, -1)]
    _disk(monkeypatch, total=1000 * MB, free=100 * MB)  # 10% free: under the 20% floor

    removed = backup_service._prune_for_space()

    assert removed == stamps[:3]  # the newest 3 are never pruned, however full the disk


def test_newest_three_survive_even_when_nothing_would_fit(isolated, monkeypatch):
    _, backups_dir = isolated
    stamps = [_seed(backups_dir, d, 50 * MB) for d in range(5, 0, -1)]
    _disk(monkeypatch, total=100 * MB, free=0)

    backup_service._prune_for_space()

    assert sorted(p.stem for p in backups_dir.glob("*.zip")) == sorted(stamps[-3:])


def test_the_backup_being_restored_is_never_pruned_for_space(isolated, monkeypatch):
    _, backups_dir = isolated
    stamps = [_seed(backups_dir, d, 10 * MB) for d in range(6, 0, -1)]
    _disk(monkeypatch, total=100 * MB, free=0)

    backup_service._prune_for_space(keep=stamps[0])

    assert (backups_dir / f"{stamps[0]}.zip").exists()


def test_space_pruning_is_a_noop_when_the_disk_is_roomy(isolated):
    _, backups_dir = isolated
    for d in range(10, 0, -1):
        _seed(backups_dir, d, MB)

    assert backup_service._prune_for_space() == []
    assert len(list(backups_dir.glob("*.zip"))) == 10


def test_run_backup_refuses_before_writing_when_it_would_leave_too_little_free(
    isolated, monkeypatch
):
    data_dir, backups_dir = isolated
    db = data_dir / "onw.db"
    db.write_bytes(b"x" * (10 * MB))
    monkeypatch.setattr(backup_service, "_live_db_path", lambda: db)
    _disk(monkeypatch, total=100 * MB, free=25 * MB)  # needs ~20 MB, would leave 5% free

    result = backup_service.run_backup(now=NOW, trigger="auto")

    assert result["ok"] is False
    assert result["code"] == "insufficient_disk_space"
    assert "10 MB must stay free" in result["error"]
    assert list(backups_dir.iterdir()) == []  # nothing written, not even a partial


def test_require_room_is_a_typed_error(tmp_path, monkeypatch):
    _disk(monkeypatch, total=100 * MB, free=15 * MB)
    disk_space.require_room(tmp_path, 5 * MB, what="x")  # leaves exactly 10%: allowed
    with pytest.raises(InsufficientDiskSpaceError):
        disk_space.require_room(tmp_path, 6 * MB, what="x")


def test_a_big_disk_needs_a_gigabyte_spare_not_a_tenth_of_itself(tmp_path, monkeypatch):
    """0.1.90: a Mac with 34 GB free of 460 GB refused an 8 MB pre-update copy, so the app would
    not start after updating."""
    _disk(monkeypatch, total=460 * GB, free=34 * GB)
    disk_space.require_room(tmp_path, 8 * MB, what="x")

    _disk(monkeypatch, total=460 * GB, free=GB + 8 * MB)
    disk_space.require_room(tmp_path, 8 * MB, what="x")  # leaves exactly 1 GB: allowed
    with pytest.raises(InsufficientDiskSpaceError, match="1024 MB must stay free"):
        disk_space.require_room(tmp_path, 9 * MB, what="x")


def test_a_hosted_10_gb_disk_keeps_its_floor(tmp_path, monkeypatch):
    _disk(monkeypatch, total=10 * GB, free=GB + 5 * MB)
    disk_space.require_room(tmp_path, 5 * MB, what="x")
    with pytest.raises(InsufficientDiskSpaceError):
        disk_space.require_room(tmp_path, 6 * MB, what="x")


def test_a_refused_scheduled_backup_starts_failing_and_notifies_once(isolated, monkeypatch):
    data_dir, _ = isolated
    db = data_dir / "onw.db"
    db.write_bytes(b"x" * MB)
    monkeypatch.setattr(backup_service, "_live_db_path", lambda: db)
    _disk(monkeypatch, total=100 * MB, free=5 * MB)
    from backend.db import NotificationLogStore

    backup_service.run_backup(now=NOW, trigger="auto")
    backup_service.run_backup(now=NOW + timedelta(days=1), trigger="auto")

    fields = backup_service.health_fields()
    assert fields["backup_failing_since"] == NOW.isoformat()
    assert fields["last_backup_ok_at"] is None
    titles = [s["title"] for s in NotificationLogStore().all()]
    assert titles.count("Daily backup is failing") == 1


def test_a_successful_backup_clears_the_failure(isolated, monkeypatch):
    AppConfigStore().set_backup_outcome(last_ok_at="2026-12-01T00:00:00+00:00", failing_since="x")

    assert backup_service.run_backup(now=NOW, trigger="auto")["ok"] is True

    fields = backup_service.health_fields()
    assert fields["backup_failing_since"] is None
    assert fields["last_backup_ok_at"] == NOW.isoformat()


def test_a_failed_manual_backup_does_not_mark_the_daily_one_failing(isolated, monkeypatch):
    data_dir, _ = isolated
    db = data_dir / "onw.db"
    db.write_bytes(b"x" * MB)
    monkeypatch.setattr(backup_service, "_live_db_path", lambda: db)
    _disk(monkeypatch, total=100 * MB, free=5 * MB)

    assert backup_service.run_backup(now=NOW, force=True, trigger="manual")["ok"] is False

    assert backup_service.health_fields()["backup_failing_since"] is None


def test_health_fields_carry_sizes_and_timestamps_only(isolated):
    data_dir, _ = isolated

    fields = backup_service.health_fields()

    assert set(fields) == {
        "disk_free_bytes",
        "disk_total_bytes",
        "wal_bytes",
        "last_backup_ok_at",
        "backup_failing_since",
    }
    assert all(not isinstance(v, str) or v[:2] == "20" for v in fields.values())


def _clear_stored_retention():
    from backend.db.app_config_store import BACKUP_RETENTION_DAYS_KEY

    store = AppConfigStore()
    with store._use_conn(None) as conn:
        raw = store._read_raw(conn=conn)
        raw.pop(BACKUP_RETENTION_DAYS_KEY, None)
        store.save(raw, conn=conn)


def test_retention_defaults_to_30_days_off_hosting(db_isolated, monkeypatch):
    monkeypatch.delenv("ONW_GATEWAY_TOKEN", raising=False)
    from backend.core import config

    config._settings = None
    _clear_stored_retention()
    assert AppConfigStore().get_backup_retention_days() == DEFAULT_BACKUP_RETENTION_DAYS


def test_retention_defaults_to_7_days_when_hosted_and_never_chosen(db_isolated, monkeypatch):
    monkeypatch.setenv("ONW_GATEWAY_TOKEN", "g" * 40)
    from backend.core import config

    config._settings = None
    try:
        _clear_stored_retention()
        assert AppConfigStore().get_backup_retention_days() == HOSTED_BACKUP_RETENTION_DAYS == 7
    finally:
        config._settings = None


def test_an_explicit_owner_choice_beats_the_hosted_default(db_isolated, monkeypatch):
    monkeypatch.setenv("ONW_GATEWAY_TOKEN", "g" * 40)
    from backend.core import config

    config._settings = None
    try:
        AppConfigStore().set_backup_retention_days(30)
        assert AppConfigStore().get_backup_retention_days() == 30
    finally:
        config._settings = None


def test_health_endpoint_reports_disk_and_backup_state_unauthenticated(db_isolated):
    from fastapi.testclient import TestClient

    from backend.main import app

    body = TestClient(app).get("/api/health").json()

    assert body["disk_total_bytes"] > 0
    assert body["disk_free_bytes"] > 0
    assert body["wal_bytes"] >= 0
    assert "last_backup_ok_at" in body and "backup_failing_since" in body
