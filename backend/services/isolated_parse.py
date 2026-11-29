"""Parse a file from a stranger in a child process with a time limit and a memory cap.

An email attachment is attacker-chosen bytes. ``attachment_parse.parse_upload`` hands them to
PyMuPDF, pypdf and the Excel readers — C and Python parsers with a history of hangs and
memory blow-ups on crafted input. In-process, one bad PDF could stall or OOM the whole
server. Here each file is parsed by a fresh ``python -m backend.services.isolated_parse``:

  * a wall-clock limit — the parent kills the child's whole tree when it runs out;
  * a CPU-time and memory cap the child sets on ITSELF before importing any parser
    (``resource.setrlimit`` on POSIX; a Job Object on Windows via ``sandbox.win_job``);
  * a scrubbed environment (``core.child_env``) — no secrets reach the parser;
  * output bounded IN the child — it returns at most ``max_chars`` of text.

The child is not a filesystem jail (no chroot/seccomp): the threat is a parser bug that hangs
or eats memory, not code execution. Only the text kind of result is returned; an image or a
scanned page comes back as its kind with no data.
"""

from __future__ import annotations

import json
import logging
import subprocess
import sys
from pathlib import Path

from backend.core.child_env import scrubbed_environ
from backend.core.process_tree import IS_WINDOWS, kill_tree, spawn_kwargs
from backend.services.attachment_parse import PasswordProtectedPdfError

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 30
CPU_SECONDS = 30
MEMORY_BYTES = 1024 * 1024 * 1024

_PROJECT_ROOT = Path(__file__).resolve().parents[2]
_MODULE = "backend.services.isolated_parse"


class ParseTimeoutError(Exception):
    """The child ran out of time and was killed."""


class ParseCrashedError(Exception):
    """The child died without an answer — killed for memory or CPU, or crashed."""


def parse_text(
    filename: str, mime: str, content: bytes, *, max_chars: int, timeout: float = TIMEOUT_SECONDS
) -> dict:
    """``{"kind": ..., "text": ...}`` for ``content``, parsed in a capped child.

    Raises ``PasswordProtectedPdfError`` / ``ValueError`` exactly as ``parse_upload`` does,
    ``ParseTimeoutError`` on timeout and ``ParseCrashedError`` if the child dies."""
    header = json.dumps({"filename": filename, "mime": mime, "max_chars": max_chars})
    stdin = header.encode() + b"\n" + content
    out = _run_child(stdin, timeout)
    try:
        answer = json.loads(out)
    except ValueError as e:
        raise ParseCrashedError("unreadable answer from the parser child") from e
    error = answer.get("error")
    if error == "password":
        raise PasswordProtectedPdfError("password-protected PDF")
    if error == "unsupported":
        raise ValueError("not a file type that can be read as text")
    if error:
        raise ParseCrashedError(str(error))
    return {"kind": answer.get("kind"), "text": answer.get("text") or ""}


def _run_child(stdin: bytes, timeout: float) -> bytes:
    job = _windows_job()
    kwargs = spawn_kwargs()
    if job is not None:
        from backend.sandbox import win_job

        kwargs = {"creationflags": kwargs["creationflags"] | win_job.CREATE_SUSPENDED}
    proc = subprocess.Popen(
        [sys.executable, "-m", _MODULE],
        cwd=str(_PROJECT_ROOT),
        env=scrubbed_environ(),
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        close_fds=True,
        **kwargs,
    )
    try:
        if job is not None:
            job.attach(proc)
        try:
            out, _ = proc.communicate(stdin, timeout=timeout)
        except subprocess.TimeoutExpired as e:
            raise ParseTimeoutError(f"parser took longer than {timeout:g}s") from e
        if proc.returncode != 0:
            raise ParseCrashedError(f"parser child exited with {proc.returncode}")
        return out
    finally:
        _stop(proc, job)


def _windows_job():
    if not IS_WINDOWS:
        return None
    from backend.sandbox import win_job

    return win_job.JobObject(cpu_seconds=CPU_SECONDS, memory_bytes=MEMORY_BYTES)


def _stop(proc: subprocess.Popen, job) -> None:
    if proc.poll() is None:
        if job is not None:
            job.terminate()
        else:
            kill_tree(proc.pid)
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
    if job is not None:
        job.close()


# ── child side ───────────────────────────────────────────────────────────────


def _cap_self() -> None:
    """POSIX: cap this process's CPU time and memory before any parser is imported. macOS
    does not enforce an address-space cap, so the data-segment cap is tried too; a cap the
    platform refuses is skipped — the parent's wall-clock kill still holds."""
    if IS_WINDOWS:
        return
    import resource

    caps = (
        (resource.RLIMIT_CPU, CPU_SECONDS),
        (resource.RLIMIT_AS, MEMORY_BYTES),
        (resource.RLIMIT_DATA, MEMORY_BYTES),
    )
    for which, value in caps:
        try:
            resource.setrlimit(which, (value, value))
        except (ValueError, OSError):
            continue


def _child_main() -> int:
    _cap_self()
    raw = sys.stdin.buffer.read()
    head, _, content = raw.partition(b"\n")
    req = json.loads(head)
    from backend.services.attachment_parse import parse_upload

    try:
        parsed = parse_upload(req.get("filename") or "", req.get("mime") or "", content)
    except PasswordProtectedPdfError:
        answer = {"error": "password"}
    except ValueError:
        answer = {"error": "unsupported"}
    except MemoryError:
        answer = {"error": "out of memory"}
    else:
        text = parsed.get("text") if parsed.get("kind") == "text" else None
        cap = int(req.get("max_chars") or 0)
        answer = {"kind": parsed.get("kind"), "text": (text or "")[: cap + 1]}
    sys.stdout.write(json.dumps(answer))
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(_child_main())
