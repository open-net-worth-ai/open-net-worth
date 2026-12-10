"""What one push carries, sealed for one phone (``docs/design/mobile/PUSH_RELAY.md`` §2).

The plaintext is compact JSON the iPhone decodes as ``PushMessage``; it is padded with 0x80 then
zeros to 512, 1024 or 2048 bytes, so its length does not say what kind of notification it is,
then sealed with HPKE Auth mode to the phone's key. Only the result leaves this server.
"""

from __future__ import annotations

import base64
import json
from dataclasses import dataclass
from typing import Optional

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey

from backend.services.phone_push import hpke

VERSION = 1
BUCKETS = (512, 1024, 2048)
KINDS = ("approval", "briefing", "alert")
_TITLE_MAX = 120
_ELLIPSIS = "…"


@dataclass(frozen=True)
class PushContent:
    kind: str
    title: str
    body: str
    thread: Optional[str] = None
    open: Optional[dict[str, str]] = None


def info(registration_id: str) -> bytes:
    return b"onw-push-v1" + registration_id.encode()


def _frame(content: PushContent, body: str, seq: int, ts: str) -> bytes:
    doc: dict = {
        "v": VERSION,
        "kind": content.kind,
        "title": content.title[:_TITLE_MAX],
        "body": body,
    }
    if content.thread:
        doc["thread"] = content.thread
    if content.open:
        doc["open"] = {str(k): str(v) for k, v in content.open.items()}
    doc["seq"] = seq
    doc["ts"] = ts
    return json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()


def plaintext(content: PushContent, seq: int, ts: str) -> bytes:
    """The padded frame. A body too long for the largest bucket is cut, by whole characters,
    with an ellipsis — the notification says less, never fails to arrive."""
    if content.kind not in KINDS:
        raise ValueError(f"unknown push kind {content.kind!r}")
    body = content.body
    raw = _frame(content, body, seq, ts)
    limit = BUCKETS[-1] - 1  # room for the 0x80 marker
    while len(raw) > limit and body:
        over = len(raw) - limit
        body = body[: max(0, len(body) - max(1, over // 4) - 1)].rstrip()
        raw = _frame(content, body + _ELLIPSIS if body else "", seq, ts)
    if len(raw) > limit:
        raise ValueError("push frame too large even with an empty body")
    size = next(b for b in BUCKETS if len(raw) + 1 <= b)
    return raw + b"\x80" + b"\x00" * (size - len(raw) - 1)


def seal(
    content: PushContent,
    *,
    seq: int,
    ts: str,
    registration_id: str,
    device_pk: bytes,
    server_sk: bytes,
) -> str:
    """``b64url(enc || ciphertext)`` without padding — the ``payload`` the relay forwards."""
    sealed = hpke.seal_auth(
        X25519PublicKey.from_public_bytes(device_pk),
        X25519PrivateKey.from_private_bytes(server_sk),
        info(registration_id),
        plaintext(content, seq, ts),
    )
    return base64.urlsafe_b64encode(sealed).rstrip(b"=").decode()
