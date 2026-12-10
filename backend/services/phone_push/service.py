"""Phone push: pairing a phone and sending it notifications (ADR
``2026-12-09-iphone-push-goes-through-a-content-blind-relay-as-end-to-end-encrypted-payloads``).

Flag ``phone_push``: off, the status says so and nothing is paired or sent. Push is also
Private Cloud only for now: the relay is ours and signs with our Apple team, so a self-hosted
server offers no push even with the flag on. Every send is sealed
here, for one phone, before it leaves; the relay and Apple only ever carry ciphertext.
"""

from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from typing import Optional

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey

from backend.core.config import get_settings
from backend.core.errors import (
    ConflictError,
    ExternalServiceError,
    NotFoundError,
    ValidationError,
)
from backend.db.phone_push_store import PhonePushStore
from backend.services.feature_flags import enabled as flag_enabled
from backend.services.phone_push import envelope, hpke, relay

_log = logging.getLogger(__name__)

FLAG = "phone_push"
MAX_DEVICES = 10
_REG_RE = re.compile(r"^reg_[a-z2-7]{26}$")
_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{43}$")
_HEX_KEY_RE = re.compile(r"^[0-9a-f]{64}$")


def private_cloud() -> bool:
    """A Private Cloud instance is the one behind our gateway (``ONW_GATEWAY_TOKEN``)."""
    return get_settings().gateway_token is not None


def enabled() -> bool:
    return private_cloud() and flag_enabled(FLAG)


def _off_message() -> str:
    if not private_cloud():
        return "Phone notifications are available on Private Cloud for now."
    return "Phone notifications are off on this server."


def relay_url() -> str:
    return relay.DEFAULT_RELAY_URL


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _public(device: dict) -> dict:
    return {
        "registration_id": device["registration_id"],
        "name": device.get("name") or "iPhone",
        "added_at": device.get("added_at"),
    }


def has_devices() -> bool:
    return bool(PhonePushStore().get().get("devices"))


def status() -> dict:
    """What Settings › Notifications on the phone shows (``PhonePushStatus``)."""
    if not enabled():
        return {
            "enabled": False,
            "relay_url": None,
            "devices": [],
            "private_cloud_only": not private_cloud(),
        }
    devices = PhonePushStore().get().get("devices") or []
    return {
        "enabled": True,
        "relay_url": relay_url(),
        "devices": [_public(d) for d in devices],
        "private_cloud_only": False,
    }


def _validate(registration_id: str, device_pk: str, send_token: str, name: str) -> str:
    if not _REG_RE.match(registration_id or ""):
        raise ValidationError("registration_id is not a relay registration")
    if not _HEX_KEY_RE.match((device_pk or "").lower()):
        raise ValidationError("device_pk must be a 32-byte X25519 public key, in hex")
    if not _TOKEN_RE.match(send_token or ""):
        raise ValidationError("send_token is not a relay send token")
    clean = " ".join((name or "").split())[:64]
    return clean or "iPhone"


def pair(registration_id: str, device_pk: str, send_token: str, name: str) -> dict:
    """Remember a phone and hand back this server's push key for it to pin. Pairing the same
    registration again replaces it (the phone re-registered with a new APNs token)."""
    if not enabled():
        raise ConflictError(_off_message())
    clean_name = _validate(registration_id, device_pk, send_token, name)
    device = {
        "registration_id": registration_id,
        "device_pk": device_pk.lower(),
        "send_token": send_token,
        "name": clean_name,
        "added_at": _now(),
        "seq": 0,
    }

    def change(doc: dict) -> dict:
        if not doc.get("server_sk"):
            doc["server_sk"] = X25519PrivateKey.generate().private_bytes_raw().hex()
        others = [d for d in doc.get("devices") or [] if d["registration_id"] != registration_id]
        if len(others) >= MAX_DEVICES:
            raise ConflictError(f"At most {MAX_DEVICES} phones can get notifications.")
        doc["devices"] = others + [device]
        return doc

    doc = PhonePushStore().update(change)
    server_sk = X25519PrivateKey.from_private_bytes(bytes.fromhex(doc["server_sk"]))
    return {"server_pk": hpke.raw_public(server_sk.public_key()).hex()}


def _remove(registration_id: str) -> Optional[dict]:
    removed: list[dict] = []

    def change(doc: dict) -> dict:
        devices = doc.get("devices") or []
        removed.extend(d for d in devices if d["registration_id"] == registration_id)
        doc["devices"] = [d for d in devices if d["registration_id"] != registration_id]
        return doc

    PhonePushStore().update(change)
    return removed[0] if removed else None


async def unpair(registration_id: str) -> None:
    device = _remove(registration_id)
    if device is None:
        raise NotFoundError("No phone with that registration.", registration_id=registration_id)
    await relay.unregister(relay_url(), registration_id, device["send_token"])


def _next_seq(registration_id: str) -> Optional[tuple[dict, bytes]]:
    """Claim the phone's next sequence number (the phone refuses one it has seen) and read
    what sealing needs, in one write."""
    claimed: list[tuple[dict, bytes]] = []

    def change(doc: dict) -> dict:
        for d in doc.get("devices") or []:
            if d["registration_id"] == registration_id:
                d["seq"] = int(d.get("seq") or 0) + 1
                claimed.append((dict(d), bytes.fromhex(doc["server_sk"])))
        return doc

    PhonePushStore().update(change)
    return claimed[0] if claimed else None


async def _send_one(registration_id: str, content: envelope.PushContent, priority: int) -> str:
    claimed = _next_seq(registration_id)
    if claimed is None:
        return "gone"
    device, server_sk = claimed
    payload = envelope.seal(
        content,
        seq=device["seq"],
        ts=_now(),
        registration_id=registration_id,
        device_pk=bytes.fromhex(device["device_pk"]),
        server_sk=server_sk,
    )
    try:
        await relay.push(relay_url(), registration_id, device["send_token"], payload, priority)
    except relay.RegistrationGone:
        _remove(registration_id)  # the app was deleted: stop sealing for a phone that is gone
        return "dropped"
    return "sent"


async def deliver(content: envelope.PushContent, *, priority: int = 10) -> dict:
    """Seal ``content`` for every paired phone and hand each to the relay. One phone failing
    never stops the others; returns counts, never raises for a single phone."""
    if not enabled():
        return {"skipped": "phone_push_off"}
    devices = PhonePushStore().get().get("devices") or []
    if not devices:
        return {"skipped": "no_phones"}
    counts = {"sent": 0, "dropped": 0, "failed": 0}
    for device in devices:
        try:
            outcome = await _send_one(device["registration_id"], content, priority)
        except Exception as exc:  # per-phone isolation
            _log.warning("phone push: a send failed: %s", type(exc).__name__)
            outcome = "failed"
        if outcome in counts:
            counts[outcome] += 1
    return counts


async def send_test() -> dict:
    if not enabled():
        raise ConflictError(_off_message())
    result = await deliver(
        envelope.PushContent(
            kind="alert",
            title="Open Net Worth",
            body="Notifications are working on this phone.",
        )
    )
    if result.get("skipped") == "no_phones":
        raise ConflictError("No phone is paired for notifications yet.")
    if not result.get("sent"):
        raise ExternalServiceError("The push relay didn't take the notification. Try again later.")
    return result
