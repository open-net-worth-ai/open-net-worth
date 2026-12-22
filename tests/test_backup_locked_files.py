"""A backup or a restore while the app holds its own lock files, which is whenever it runs.

Windows byte locks are mandatory: reading ``scheduler.lock`` while this process holds it raises
PermissionError, so "Back up now" and every daily backup failed there (a user's "Backup failed
(HTTP 500)", 2026-12-21). Listed in CI's focused Windows job: only Windows shows the failure.
"""

from __future__ import annotations

import zipfile

import pytest

from backend.core.io import data_maintenance_lock
from backend.scheduler_owner import SchedulerOwnership
from backend.services import backup as backup_service


@pytest.fixture
def running_app(tmp_path, monkeypatch, db_isolated):
    """DATA_DIR as a running app has it: its data, and a scheduler lock held by this process."""
    data_dir = tmp_path / "data"
    (data_dir / "backups").mkdir(parents=True)
    (data_dir / "accounts.json").write_text("[]")
    (data_dir / ".automation-trigger.lock").write_text("")
    monkeypatch.setattr(backup_service, "DATA_DIR", data_dir)
    monkeypatch.setattr(backup_service, "BACKUPS_DIR", data_dir / "backups")
    owner = SchedulerOwnership(data_dir / "scheduler.lock", lambda: None)
    assert owner.try_acquire()
    yield data_dir
    owner._handle.close()


def test_a_backup_runs_while_the_scheduler_lock_is_held(running_app):
    result = backup_service.run_backup(force=True, trigger="manual")

    assert result["ok"] is True, result
    with zipfile.ZipFile(running_app / "backups" / f"{result['name']}.zip") as zf:
        assert zf.namelist() == ["accounts.json"]


def test_a_backup_runs_while_a_data_write_holds_the_maintenance_lock(running_app):
    with data_maintenance_lock(running_app, exclusive=True):
        result = backup_service.run_backup(force=True, trigger="manual")

    assert result["ok"] is True, result
    with zipfile.ZipFile(running_app / "backups" / f"{result['name']}.zip") as zf:
        assert zf.namelist() == ["accounts.json"]


def test_a_restore_leaves_the_held_locks_alone_even_when_the_archive_has_them(running_app):
    """Backups made before this fix carry the lock files. Replacing one the app holds fails on
    Windows, after the delete pass; deleting one anywhere lets a second owner in."""
    name = "20261201T033000Z"
    with zipfile.ZipFile(running_app / "backups" / f"{name}.zip", "w") as zf:
        zf.writestr("accounts.json", '[{"id": "restored"}]')
        zf.writestr("scheduler.lock", "")
    (running_app / "later.json").write_text("[]")
    lock = running_app / "scheduler.lock"
    before = lock.stat().st_ino

    result = backup_service.restore_backup(name)

    assert result["ok"] is True, result
    assert "restored" in (running_app / "accounts.json").read_text()
    assert not (running_app / "later.json").exists()
    assert lock.stat().st_ino == before
    assert (running_app / ".automation-trigger.lock").exists()
    assert not SchedulerOwnership(lock, lambda: None).try_acquire()


def test_a_users_own_file_with_a_lock_name_is_still_backed_up(running_app):
    nested = running_app / "documents" / "scheduler.lock"
    nested.parent.mkdir()
    nested.write_text("mine")

    result = backup_service.run_backup(force=True, trigger="manual")

    assert result["ok"] is True, result
    with zipfile.ZipFile(running_app / "backups" / f"{result['name']}.zip") as zf:
        assert "documents/scheduler.lock" in zf.namelist()
