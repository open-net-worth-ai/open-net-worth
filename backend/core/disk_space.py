"""Disk-space arithmetic for the files the app writes on its own (backups, pre-migrate copies).

One place decides what "too full" means, so the daily backup, the pre-migrate copy and the
health probe agree. Stdlib only; every call is one ``statvfs`` or ``stat`` — cheap enough for
the unauthenticated health probe. A hosted agent's 10 GB data disk filled with its own backups
and its WAL (2026-12-11) and the next update then had no room for its pre-migrate copy.
"""

from __future__ import annotations

import shutil
from pathlib import Path

from backend.core.errors import InsufficientDiskSpaceError

# A write may not leave less than this fraction of the filesystem free ...
MIN_FREE_AFTER_WRITE = 0.10
# ... or less than this, whichever is smaller. The fraction alone asked a 460 GB laptop to keep
# 46 GB free for an 8 MB copy, and 0.1.90's update then refused to start the app.
MAX_FREE_FLOOR_BYTES = 1024 * 1024 * 1024
# Backups of one kind may hold at most this fraction of the filesystem ...
MAX_BACKUP_SHARE = 0.25
# ... and are pruned (oldest first) whenever free space falls below this fraction.
PRUNE_BELOW_FREE = 0.20


def usage(path: Path) -> tuple[int, int]:
    """``(total_bytes, free_bytes)`` of the filesystem holding ``path`` (or its nearest parent)."""
    probe = path
    while not probe.exists() and probe != probe.parent:
        probe = probe.parent
    du = shutil.disk_usage(probe)
    return du.total, du.free


def file_bytes(path: Path) -> int:
    """Size of ``path`` on disk, 0 when it does not exist."""
    try:
        return path.stat().st_size
    except OSError:
        return 0


def free_floor(total_bytes: int) -> int:
    """The free space a write must leave on a filesystem of ``total_bytes``."""
    return min(int(total_bytes * MIN_FREE_AFTER_WRITE), MAX_FREE_FLOOR_BYTES)


def require_room(path: Path, needed_bytes: int, *, what: str) -> None:
    """Raise ``InsufficientDiskSpaceError`` unless writing ``needed_bytes`` under ``path`` leaves
    at least ``free_floor`` bytes free."""
    total, free = usage(path)
    if total <= 0:
        return
    floor = free_floor(total)
    if free - needed_bytes < floor:
        raise InsufficientDiskSpaceError(
            f"Not enough disk space for {what}: it needs about {_mb(needed_bytes)} MB and only "
            f"{_mb(free)} MB of {_mb(total)} MB is free "
            f"({_mb(floor)} MB must stay free). Free some space and retry."
        )


def over_budget(path: Path, held_bytes: int) -> bool:
    """True when backups holding ``held_bytes`` on ``path``'s filesystem take too much of it:
    more than ``MAX_BACKUP_SHARE`` of the disk, or free space under ``PRUNE_BELOW_FREE``."""
    total, free = usage(path)
    if total <= 0:
        return False
    return held_bytes > total * MAX_BACKUP_SHARE or free < total * PRUNE_BELOW_FREE


def _mb(n: int) -> int:
    return round(n / (1024 * 1024))
