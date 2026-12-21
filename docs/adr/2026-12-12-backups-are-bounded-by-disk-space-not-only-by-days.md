---
title: Backups are bounded by disk space, not only by days
status: Accepted
date: 2026-12-12
deciders: Claude agent + repo owner (to ratify)
---

# Backups are bounded by disk space, not only by days

## Context

On 2026-12-11 a hosted Private Cloud agent (10 GB data disk) filled up and an update then failed
because the migration's pre-update copy had no room. On the disk: `onw.db` 450 MB, its `-wal`
3 GB (never truncated), 27 daily backup zips at ~170 MB (4.1 GB, retention 30 days), five
`pre-migrate-*.db` copies at ~360 MB. The daily backup had been failing since Dec 5 and nothing
surfaced it. Retention by age alone does not bound anything: a backup's size grows with the book,
and a hosted disk is small.

## Decision

1. **The WAL is bounded.** Every SQLite connection sets `PRAGMA journal_size_limit` (64 MB), and
   the scheduler runs `wal_checkpoint(TRUNCATE)` every 3 hours off the event loop, retrying while
   a reader holds it busy (`db/engine.checkpoint_wal`).
2. **Backups are pruned by space as well as age** (`core/disk_space.py` holds the arithmetic).
   After the age prune, the oldest backups are deleted while the backups hold more than 25% of
   the filesystem or free space is under 20%. The newest 3 daily zips (and the one a restore is
   reading) are never pruned for space. Pre-migrate copies keep 2 (was 5) under the same rule,
   with only the just-verified copy protected.
3. **Space is checked before writing.** `run_backup` and the pre-migrate copy estimate their size
   from the database's size; if the write would leave under 10% of the filesystem free they
   first thin old copies, then refuse with `InsufficientDiskSpaceError`. A refused pre-migrate
   copy raises `MigrationError` before the live database is touched and the app does not boot:
   fail-closed, the database is left exactly as found (ADR
   `2026-09-06-database-ahead-of-code-is-refused-untouched`).
4. **Hosted agents default to 7 days.** With no stored `backup_retention_days` the default is 7
   when gateway mode is on (`ONW_GATEWAY_TOKEN`, the Private Cloud signal the app already
   reads), else 30. An owner's explicit value always wins; there is no migration, the default is
   read-time.
5. **A failing backup is visible.** The scheduled run's failure records `backup_failing_since`
   (cleared by the next success, kept with `last_backup_ok_at` in the app-config row) and posts
   one notification per failing episode. `GET /api/health` reports `disk_free_bytes`,
   `disk_total_bytes`, `wal_bytes`, `last_backup_ok_at`, `backup_failing_since`: sizes and
   timestamps only, no paths or names, so it stays safe on the unauthenticated, gateway-exempt
   probe (statvfs, stat, one settings row).

## Consequences

- A disk under pressure loses history (never the newest 3) instead of failing a backup or an
  update; on a very small disk the history can shrink to 3 days.
- The pre-update copy no longer keeps 5 generations; 2 are enough, as each update takes a fresh
  one.
- A manual backup that is refused for space returns the error to the caller and does not mark
  the daily backup failing.

## Amendment, 2026-12-21: the floor is at most 1 GB

Point 3's floor is now 10% of the filesystem **or 1 GB, whichever is smaller**
(`disk_space.free_floor`). A share of the disk is a poor measure on a large one: a 460 GB laptop
with 34 GB free was refused an 8 MB pre-update copy, and the first release to carry a migration
after this rule (0.1.90) would not start there. A 10 GB hosted disk keeps the same floor as before.
The pruning thresholds in point 2 are unchanged.

## Alternatives considered

- **Cap bytes only for hosted.** Rejected: any small disk fills the same way.
- **Page-count `wal_autocheckpoint` tuning.** It cannot recycle past a pinned reader; the limit
  plus a scheduled TRUNCATE does.
- **Notify on every failed day.** Rejected as noise; the health field carries the persistent state.

## Agent provenance

- **Decided by:** Claude agent, from the 2026-12-11 hosted-agent incident brief
- **Lane / branch:** `fix/disk-cannot-fill`
