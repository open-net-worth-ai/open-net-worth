"""Our logo host, ``logos.opennetworth.ai``: a file fetched the first time it is needed, or the
whole set kept on this server (``keep_all``) so nothing is asked for one at a time.

Paths are relative to the set's version: ``light/stocks/AAPL.webp``, ``merchants.json``. Ticker
and merchant logos both read through here. ADR
``2026-12-15-ticker-logos-are-fetched-one-at-a-time-from-our-own-host`` (+ amendment).
"""

from __future__ import annotations

import hashlib
import io
import json
import logging
import re
import shutil
import threading
import time
import urllib.error
import zipfile
from datetime import UTC, datetime
from pathlib import Path

from backend.core.io import atomic_write_bytes
from backend.core.net_guard import UnsafeUrlError
from backend.core.paths import TICKER_LOGOS_DIR
from backend.core.pinned_http import PinnedFetchError, pinned_urlopen
from backend.db.app_config_store import (
    COMPANY_LOGOS_FLAG,
    LOGOS_KEEP_ALL_FLAG,
    AppConfigStore,
)

_log = logging.getLogger(__name__)

VERSION = "v2"
_BASE_URL = f"https://logos.opennetworth.ai/{VERSION}"
_DIR = TICKER_LOGOS_DIR / VERSION
_PACK_ROOT = TICKER_LOGOS_DIR / "pack"
_PACK_DIR = _PACK_ROOT / VERSION
_TIMEOUT = 4.0
_PACK_TIMEOUT = 120.0
_MAX_BYTES = 64 * 1024
_MAX_INDEX_BYTES = 2 * 1024 * 1024
_MAX_PACK_BYTES = 96 * 1024 * 1024
_MAX_PACK_FILES = 60_000
_MISS_TTL = 24 * 3600  # a file the host does not have is asked about again after a day
_INDEX_TTL = 3600  # merchants.json is rebuilt in place; the host keeps it an hour too
_PACK_CHECK_EVERY = 24 * 3600
_COOLDOWN = 10 * 60  # after the host fails, stop asking for anything for this long
_HEADERS = {"User-Agent": "OpenNetWorth/1.0 (logos)"}
_PATH_RE = re.compile(
    r"(light|dark)/(stocks|crypto|merchants|listings)/[A-Za-z0-9]+([.-][A-Za-z0-9]+)*\.webp"
    r"|merchants\.json"
)

_fetch_slots = threading.BoundedSemaphore(4)
_retry_after = 0.0
_pack_lock = threading.Lock()
_pack_state: dict = {"state": "idle", "error": None}


class _HostDown(Exception):
    pass


def enabled() -> bool:
    """The owner's switch (Settings → Appearance → Logos); default on."""
    return AppConfigStore().get_flag(COMPANY_LOGOS_FLAG, default=True)


def set_enabled(value: bool) -> bool:
    return AppConfigStore().set_flag(COMPANY_LOGOS_FLAG, value)


def keep_all() -> bool:
    """Whether this server keeps the whole set and never asks for one logo at a time."""
    return AppConfigStore().get_flag(LOGOS_KEEP_ALL_FLAG, default=False)


def get_file(rel: str) -> bytes | None:
    """A logo (WebP) from the set; None when it has none, when logos are off, or while the
    whole set is still downloading on a server that keeps it."""
    if not enabled() or not _PATH_RE.fullmatch(rel):
        return None
    if keep_all():
        _refresh_pack_if_due()
        return _read(_PACK_DIR / rel)
    path = _DIR / rel
    if (body := _read(path)) is not None:
        return body
    miss = path.with_suffix(".miss")
    if _age(miss) < _MISS_TTL:
        return None
    with _fetch_slots:
        if (body := _read(path)) is not None:
            return body
        try:
            body = _fetch(f"{_BASE_URL}/{rel}", _MAX_BYTES)
        except _HostDown:
            return None
        if body is None or body[:4] != b"RIFF" or body[8:12] != b"WEBP":
            if body is not None:
                _log.warning("logo host sent something that is not a small WebP image")
            atomic_write_bytes(miss, b"")
            return None
        atomic_write_bytes(path, body)
        return body


def get_index() -> dict:
    """``merchants.json``: ``{"merchants": {slug: [names]}}``; empty when there is none yet."""
    if not enabled():
        return {}
    if keep_all():
        _refresh_pack_if_due()
        return _parse(_read(_PACK_DIR / "merchants.json"))
    path = _DIR / "merchants.json"
    cached = _read(path)
    if cached is not None and _age(path) < _INDEX_TTL:
        return _parse(cached)
    with _fetch_slots:
        try:
            body = _fetch(f"{_BASE_URL}/merchants.json", _MAX_INDEX_BYTES)
        except _HostDown:
            body = None
        if body is not None and _parse(body):
            atomic_write_bytes(path, body)
            return _parse(body)
        if cached is not None:
            path.touch()  # a stale index serves for another hour rather than asking every call
        return _parse(cached)


def _read(path: Path) -> bytes | None:
    try:
        return path.read_bytes()
    except (FileNotFoundError, NotADirectoryError):
        return None


def _age(path: Path) -> float:
    try:
        return time.time() - path.stat().st_mtime
    except FileNotFoundError:
        return float("inf")


def _parse(body: bytes | None) -> dict:
    try:
        data = json.loads(body or b"")
    except ValueError:
        return {}
    return data if isinstance(data, dict) and isinstance(data.get("merchants"), dict) else {}


def _fetch(url: str, limit: int, timeout: float = _TIMEOUT) -> bytes | None:
    """The body, or None for a 404; ``_HostDown`` pauses every fetch for ``_COOLDOWN``."""
    global _retry_after
    if time.monotonic() < _retry_after:
        raise _HostDown
    try:
        with pinned_urlopen(url, headers=_HEADERS, timeout=timeout) as resp:
            body = resp.read(limit + 1)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return None
        _retry_after = time.monotonic() + _COOLDOWN
        _log.info("logo host answered %s; pausing logo fetches", exc.code)
        raise _HostDown from exc
    except (UnsafeUrlError, PinnedFetchError, OSError) as exc:
        _retry_after = time.monotonic() + _COOLDOWN
        _log.info("logo host unreachable (%s); pausing logo fetches", type(exc).__name__)
        raise _HostDown from exc
    if len(body) > limit:
        _log.warning("logo host sent more than %d bytes for %s", limit, url.rsplit("/", 1)[-1])
        return None
    return body


# ── Keeping the whole set ─────────────────────────────────────────────────────────────


def set_keep_all(value: bool) -> dict:
    """Turn keeping the whole set on (downloads it in the background) or off (deletes it)."""
    AppConfigStore().set_flag(LOGOS_KEEP_ALL_FLAG, value)
    if value:
        start_pack_download()
    else:
        with _pack_lock:
            shutil.rmtree(_PACK_ROOT, ignore_errors=True)
            _pack_state.update(state="idle", error=None)
    return pack_status()


def pack_status() -> dict:
    info = _parse_info(_read(_PACK_DIR / "pack.json"))
    return {
        "keep_all": keep_all(),
        "state": _pack_state["state"] if _pack_state["state"] != "idle" or not info else "ready",
        "error": _pack_state["error"],
        "files": info.get("files"),
        "bytes": info.get("bytes"),
        "built": info.get("built"),
        "checked": _checked_at(),
    }


def start_pack_download() -> None:
    """Download the set in the background unless a download is already running."""
    if _pack_state["state"] == "downloading":
        return
    _pack_state.update(state="downloading", error=None)
    threading.Thread(target=_download_pack, name="onw-logo-pack", daemon=True).start()


def _refresh_pack_if_due() -> None:
    if _pack_state["state"] != "downloading" and _age(_PACK_ROOT / "checked") > _PACK_CHECK_EVERY:
        start_pack_download()


def _checked_at() -> str | None:
    age = _age(_PACK_ROOT / "checked")
    if age == float("inf"):
        return None
    return datetime.fromtimestamp(time.time() - age, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_info(body: bytes | None) -> dict:
    try:
        info = json.loads(body or b"")
    except ValueError:
        return {}
    ok = isinstance(info, dict) and re.fullmatch(r"[0-9a-f]{64}", str(info.get("sha256", "")))
    return info if ok else {}


def _download_pack() -> None:
    try:
        with _pack_lock:
            _install_latest_pack()
        _pack_state.update(state="idle", error=None)
    except Exception as exc:  # noqa: BLE001 — a background job reports, never raises
        _log.warning("logo set download failed: %s", exc)
        _pack_state.update(state="failed", error=str(exc)[:200])


def _install_latest_pack() -> None:
    if not keep_all():
        return
    try:
        info = _parse_info(_fetch(f"{_BASE_URL}/pack.json", _MAX_INDEX_BYTES))
        if not info:
            raise ValueError("the logo host has no logo set to download")
        current = _parse_info(_read(_PACK_DIR / "pack.json"))
        if current.get("sha256") != info["sha256"]:
            body = _fetch(f"{_BASE_URL}/pack.zip", _MAX_PACK_BYTES, timeout=_PACK_TIMEOUT)
            if body is None or hashlib.sha256(body).hexdigest() != info["sha256"]:
                raise ValueError("the downloaded logo set does not match its checksum")
            _unpack(body, info)
    except _HostDown as exc:
        raise ValueError("the logo host could not be reached") from exc
    _PACK_ROOT.mkdir(parents=True, exist_ok=True)
    atomic_write_bytes(_PACK_ROOT / "checked", b"")


def _unpack(body: bytes, info: dict) -> None:
    """Extract into a fresh folder, then swap it in: a half-written set is never served."""
    staging = _PACK_ROOT / f"{VERSION}.new"
    shutil.rmtree(staging, ignore_errors=True)
    with zipfile.ZipFile(io.BytesIO(body)) as pack:
        members = pack.infolist()
        if len(members) > _MAX_PACK_FILES:
            raise ValueError("the logo set has too many files")
        for member in members:
            name = member.filename
            if member.is_dir():
                continue
            if not _PATH_RE.fullmatch(name):
                continue
            if member.file_size > _MAX_BYTES * 32:
                raise ValueError(f"the logo set's {name} is too large")
            target = staging / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(pack.read(member))
    (staging / "pack.json").write_text(json.dumps(info), encoding="utf-8")
    old = _PACK_ROOT / f"{VERSION}.old"
    shutil.rmtree(old, ignore_errors=True)
    if _PACK_DIR.exists():
        _PACK_DIR.rename(old)
    staging.rename(_PACK_DIR)
    shutil.rmtree(old, ignore_errors=True)
