"""Lucius's own message to the owner (tool ``notify_user``, flag ``notify_user``).

One in-app row titled "Lucius", then each channel the owner chose (``notify_routes``'
``lucius`` route) that is available now. A report goes as a file to a channel that takes
files (Telegram); every other channel gets the message. A push opens the full message, or
the commitment when an Automation reminds the owner of one of its to-dos.
"""

from __future__ import annotations

import logging

from backend.services import artifacts as artifacts_service
from backend.services import notify_routes

logger = logging.getLogger(__name__)

TITLE = "Lucius"
# Claim key for "this report already went to the owner this turn" — beside the per-channel
# claims notify_document makes, so a second notify_user of the same report sends nothing.
_OWNER_CLAIM = "owner"
_PHONE = "phone_push"
# Claim key for "the phone already got these words (or this report) this turn".
_PHONE_CLAIM = "phone_copy"


async def send_to_owner(message: str, artifact_id: str | None = None) -> dict:
    """``{"ok", "delivered", "in_app_only"}``. ``ok`` is true when an outside channel got it or
    there was none to try (``in_app_only``). Raises ``NotFoundError`` for an unknown report,
    before anything is written or sent."""
    from backend.core.channels import registered_document_channels
    from backend.services.notify import notify, notify_document

    artifact_id = (artifact_id or "").strip() or None
    if artifact_id:
        artifacts_service.get_meta(artifact_id)
        if not artifacts_service.claim_delivery(artifact_id, _OWNER_CLAIM):
            skipped = {"all": {"skipped": "already_sent_this_turn"}}
            return {"ok": True, "delivered": skipped, "in_app_only": False}
    files: list[str] = []
    delivered: dict[str, dict] = {}
    try:
        session_id = artifacts_service.current_session_id()
        signal_id = _in_app_row(message, session_id, artifact_id)

        available = _available()
        chosen = notify_routes.lucius_channels()
        delivered = {cid: {"skipped": "not_set_up"} for cid in chosen if cid not in available}
        targets = [cid for cid in chosen if cid in available]
        files = [cid for cid in targets if artifact_id and cid in registered_document_channels()]
        texts = [cid for cid in targets if cid not in files]
        if files:
            delivered.update(await notify_document(str(artifact_id), message, files))
        if texts:
            target = _open_target(signal_id, session_id, artifact_id)
            delivered.update(await notify(message, channels=texts, title=TITLE, open=target))
            if delivered.get(_PHONE, {}).get("sent"):
                for key in _copy_keys(message, artifact_id):
                    artifacts_service.claim_delivery(key, _PHONE_CLAIM)
        ok = _reached(delivered, targets)
    except Exception:
        # A failure after the claim must not leave it held, or a retry this turn would report
        # "already sent" with nothing sent.
        if artifact_id:
            _release(artifact_id, files, delivered)
        raise
    if artifact_id and not ok:
        _release(artifact_id, files, delivered)
    return {"ok": ok, "delivered": delivered, "in_app_only": not targets}


async def copy_to_phone(message: str, artifact_id: str | None = None) -> bool:
    """Push a copy of a message Lucius sent to a channel the owner's text named (Telegram, a
    webhook), when the iPhone is one of the places they hear from him. "Message me on Telegram"
    was often the only way to say "tell me", so the phone must not miss it. The same words, or
    the same report, push once a turn. True when the phone got it; never raises, because the
    send it copies has already happened."""
    from backend.services.notify import notify

    if not notify_routes.lucius_enabled():
        return False
    artifact_id = (artifact_id or "").strip() or None
    claimed: list[str] = []
    sent = False
    try:
        if _PHONE not in reached_channels() or not (message.strip() or artifact_id):
            return False
        keys = _copy_keys(message, artifact_id)
        claimed = [key for key in keys if artifacts_service.claim_delivery(key, _PHONE_CLAIM)]
        if len(claimed) < len(keys):
            # Already pushed this turn. What was just claimed stays claimed: it is the same
            # message under new words, or the same words with the report attached.
            sent = True
            return False
        body = message
        if not body.strip() and artifact_id:
            body = str(artifacts_service.get_meta(artifact_id).get("title") or TITLE)
        session_id = artifacts_service.current_session_id()
        signal_id = _in_app_row(body, session_id, artifact_id)
        target = _open_target(signal_id, session_id, artifact_id)
        result = await notify(body, channels=[_PHONE], title=TITLE, open=target)
        sent = bool(result.get(_PHONE, {}).get("sent"))
        return sent
    except Exception:
        logger.warning("could not copy a message to the phone", exc_info=True)
        return False
    finally:
        if not sent:
            for key in claimed:
                artifacts_service.release_delivery(key, _PHONE_CLAIM)


def _copy_keys(message: str, artifact_id: str | None) -> list[str]:
    words = " ".join(message.split())
    return [key for key in (artifact_id, f"text:{words}" if words else None) if key]


def _available() -> set[str]:
    """Channels connected now; an unreadable connector list counts as none, so the in-app row
    already written stands and every chosen channel is reported not set up."""
    try:
        return notify_routes.available_channel_ids()
    except Exception:
        logger.warning("notify_user: could not read the connected channels", exc_info=True)
        return set()


def _release(artifact_id: str, files: list[str], delivered: dict[str, dict]) -> None:
    """Nothing reached the owner: drop this turn's claims so a retry sends the report again."""
    artifacts_service.release_delivery(artifact_id, _OWNER_CLAIM)
    for cid in files:
        if not delivered.get(cid, {}).get("sent"):
            artifacts_service.release_delivery(artifact_id, cid)


def _in_app_row(message: str, session_id: str | None, artifact_id: str | None) -> str:
    from backend.db import NotificationLogStore

    row = NotificationLogStore().append(
        {
            "type": "notification",
            "title": TITLE,
            "summary": message,
            "trigger": "notify",
            "session_id": session_id,
            "artifact_id": artifact_id,
        }
    )
    return str(row.get("id") or "")


def _reached(delivered: dict[str, dict], targets: list[str]) -> bool:
    if not targets:
        return True
    return any(
        delivered.get(cid, {}).get("sent")
        or delivered.get(cid, {}).get("skipped") == "already_sent_this_turn"
        for cid in targets
    )


def _open_target(signal_id: str, session_id: str | None, artifact_id: str | None) -> dict:
    """What a tap opens: the commitment of a reminder, otherwise the message itself."""
    if not artifact_id:
        commitment_id = _reminded_commitment()
        if commitment_id:
            return {"screen": "commitment", "commitment_id": commitment_id}
    return {"screen": "message", "signal_id": signal_id, "session_id": session_id}


def _reminded_commitment() -> str | None:
    """The commitment this Automation run reminds the owner of. A failed lookup only costs the
    tap its target, never the message."""
    from backend.core.audit_context import get_audit_scope

    scope = get_audit_scope()
    automation_id = scope.automation_id if scope is not None else None
    if not automation_id:
        return None
    try:
        from backend.services import commitments

        return commitments.commitment_for_reminder(automation_id)
    except Exception:
        logger.warning("notify_user: commitment lookup failed for %s", automation_id, exc_info=True)
        return None


def reached_channels() -> list[str]:
    """The channels a ``notify_user`` call would try now: chosen and available. Never raises."""
    available = _available()
    return [cid for cid in notify_routes.lucius_channels() if cid in available]
