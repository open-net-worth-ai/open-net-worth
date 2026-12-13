"""SQLite storage. A registration is only: id, APNs token, environment, hash of the send
token, creation time. Nothing about the sending server is ever recorded."""

from __future__ import annotations

import hashlib
import sqlite3
import threading
from dataclasses import dataclass
from pathlib import Path

_SCHEMA = """
CREATE TABLE IF NOT EXISTS registrations (
    registration_id TEXT PRIMARY KEY,
    apns_token      TEXT NOT NULL,
    environment     TEXT NOT NULL CHECK (environment IN ('sandbox', 'production')),
    token_hash      BLOB NOT NULL,
    created_at      INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS challenges (
    challenge_hash TEXT PRIMARY KEY,
    expires_at     INTEGER NOT NULL
);
"""


@dataclass(frozen=True)
class Registration:
    registration_id: str
    apns_token: str
    environment: str
    token_hash: bytes
    created_at: int


def hash_token(token: str) -> bytes:
    return hashlib.sha256(token.encode("utf-8")).digest()


class Store:
    def __init__(self, path: Path | str) -> None:
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(str(path), check_same_thread=False, isolation_level=None)
        self._lock = threading.Lock()
        with self._lock:
            if str(path) != ":memory:":
                self._db.execute("PRAGMA journal_mode=WAL")
            self._db.executescript(_SCHEMA)

    def close(self) -> None:
        with self._lock:
            self._db.close()

    def add_registration(self, reg: Registration) -> None:
        with self._lock:
            self._db.execute(
                "INSERT INTO registrations VALUES (?, ?, ?, ?, ?)",
                (
                    reg.registration_id,
                    reg.apns_token,
                    reg.environment,
                    reg.token_hash,
                    reg.created_at,
                ),
            )

    def get_registration(self, registration_id: str) -> Registration | None:
        with self._lock:
            row = self._db.execute(
                "SELECT registration_id, apns_token, environment, token_hash, created_at "
                "FROM registrations WHERE registration_id = ?",
                (registration_id,),
            ).fetchone()
        return Registration(*row) if row else None

    def delete_registration(self, registration_id: str) -> bool:
        with self._lock:
            cur = self._db.execute(
                "DELETE FROM registrations WHERE registration_id = ?", (registration_id,)
            )
        return cur.rowcount > 0

    def count_registrations(self) -> int:
        with self._lock:
            return self._db.execute("SELECT COUNT(*) FROM registrations").fetchone()[0]

    def add_challenge(self, challenge: str, expires_at: int, now: int, max_open: int) -> bool:
        """Store a challenge; False when too many unexpired ones are already open."""
        with self._lock:
            self._db.execute("DELETE FROM challenges WHERE expires_at <= ?", (now,))
            open_count = self._db.execute("SELECT COUNT(*) FROM challenges").fetchone()[0]
            if open_count >= max_open:
                return False
            self._db.execute(
                "INSERT INTO challenges VALUES (?, ?)", (_challenge_key(challenge), expires_at)
            )
        return True

    def consume_challenge(self, challenge: str, now: int) -> bool:
        """Atomically spend a challenge: True only for a known, unexpired, unused one."""
        with self._lock:
            cur = self._db.execute(
                "DELETE FROM challenges WHERE challenge_hash = ? AND expires_at > ?",
                (_challenge_key(challenge), now),
            )
        return cur.rowcount == 1


def _challenge_key(challenge: str) -> str:
    return hashlib.sha256(challenge.encode("utf-8")).hexdigest()
