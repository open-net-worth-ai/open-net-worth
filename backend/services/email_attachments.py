"""Turn an email's attachments into what a model can read — text, bounded.

``email_get_messages`` used to drop attachments entirely, so an airline e-ticket or a PDF
statement sent by email was unreadable: Lucius could only say "it's in the attachment, which I
can't open". The bytes come from ``ingest.imap_client`` (``_attachment_parts``); parsing reuses
``attachment_parse.parse_upload`` — the same reader a file sent in chat goes through — so a PDF,
CSV, TXT, Excel or statement file reads identically from either door. An attachment is a
STRANGER's bytes, so it is parsed in a capped child process (``isolated_parse``): a crafted
file that hangs or exhausts memory kills only that child, and the whole call has one deadline.

Text only: an image or a scanned PDF is listed with a note, never inlined (a tool result is
text). Every figure is bounded here, at the tool, per the harness rule.
"""

from __future__ import annotations

import logging
import time

from backend.core.untrusted import sanitize_untrusted
from backend.services.attachment_parse import PasswordProtectedPdfError
from backend.services.isolated_parse import (
    TIMEOUT_SECONDS,
    ParseCrashedError,
    ParseTimeoutError,
    parse_text,
)

logger = logging.getLogger(__name__)

MAX_CHARS_PER_ATTACHMENT = 8000
MAX_CHARS_PER_CALL = 40000
CALL_DEADLINE_SECONDS = 90

# Parts that are part of the message's look, not a file the person sent.
_SKIP_TYPES = ("application/pgp-signature", "application/pkcs7-signature", "text/calendar")


def _one(part: dict, budget: int, seconds_left: float) -> tuple[dict, int]:
    """One attachment's model-facing entry and the characters of text it spent."""
    entry = {
        "filename": sanitize_untrusted(part.get("filename") or "attachment"),
        "content_type": part.get("content_type") or "",
        "size_kb": round((part.get("size") or 0) / 1024, 1),
    }
    if part.get("too_large"):
        return {**entry, "note": "Too large to read here."}, 0
    content = part.get("content")
    if not content:
        return {**entry, "note": "Empty."}, 0
    if budget <= 0:
        return {**entry, "note": "Not read — this call already returned its limit of text."}, 0
    if seconds_left <= 1:
        return {**entry, "note": "Not read — this call ran out of time reading attachments."}, 0
    cap = min(MAX_CHARS_PER_ATTACHMENT, budget)
    timeout = min(TIMEOUT_SECONDS, seconds_left)
    try:
        parsed = parse_text(
            entry["filename"], entry["content_type"], content, max_chars=cap, timeout=timeout
        )
    except PasswordProtectedPdfError:
        return {**entry, "note": "Password-protected PDF — cannot be read."}, 0
    except ValueError:
        return {**entry, "note": "Not a file type that can be read as text."}, 0
    except ParseTimeoutError:
        logger.warning("email attachment parse timed out: %s", entry["filename"])
        return {**entry, "note": "Took too long to read — stopped."}, 0
    except ParseCrashedError:
        logger.warning("email attachment parser died: %s", entry["filename"], exc_info=True)
        return {**entry, "note": "Could not be read — too large or malformed."}, 0
    except Exception:
        logger.warning("email attachment parse failed: %s", entry["filename"], exc_info=True)
        return {**entry, "note": "Could not be read."}, 0
    if parsed.get("kind") != "text":
        return {**entry, "note": "An image or scanned page — no text to read."}, 0
    text = sanitize_untrusted(parsed.get("text") or "").strip()
    if len(text) > cap:
        return {**entry, "text": text[:cap], "truncated": True}, cap
    return {**entry, "text": text}, len(text)


def read_attachments(messages_parts: list[list[dict]]) -> list[list[dict]]:
    """One list of readable entries per message, in order, sharing ONE text budget across the
    whole call so a batch of many emails can't return an unbounded result."""
    budget = MAX_CHARS_PER_CALL
    deadline = time.monotonic() + CALL_DEADLINE_SECONDS
    out: list[list[dict]] = []
    for parts in messages_parts:
        entries: list[dict] = []
        for part in parts or []:
            if (part.get("content_type") or "").lower() in _SKIP_TYPES:
                continue
            entry, spent = _one(part, budget, deadline - time.monotonic())
            budget -= spent
            entries.append(entry)
        out.append(entries)
    return out
