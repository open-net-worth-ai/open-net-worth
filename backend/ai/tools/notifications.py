"""Lucius notification tools.

A first-class, per-channel pair (``telegram_send_message``/``webhook_send_message``) — the
same shape as connectors.py's per-provider ``<id>_get_status``/``<id>_sync_now`` tools (RFC
.claude/rfcs/2026-08-10-connectors-architecture.md §B3): permissions are NAME-KEYED, so a
single shared ``notify(channels=[...])`` tool (retired 2026-08-20) would have let "always
allow Telegram" silently also allow Webhook, since one tool name can't distinguish which
channel a given call actually targeted. Each named tool also carries ``connector=`` so
Telegram/Webhook show a real entry in their own Connectors tool-permissions list instead of
"no tools yet" for a connector Lucius can genuinely reach. Both dispatch to the same
``services.notify.notify()`` fan-out.

**2026-08-20: renamed verb-first → connector-first** (``send_telegram_message``/
``send_webhook_message`` → ``telegram_send_message``/``webhook_send_message``) to match the
same convention every other built-in connector tool now uses. Single-operator, self-hosted
instance (ADR ``2026-08-20-no-compat-aliases-single-user-instance``): a clean rename, no
alias table entry.
"""

from __future__ import annotations

import json
from typing import Optional

from pydantic import Field

from backend.ai.tools.registry import tool
from backend.ai.tools.schema_from_model import ToolInput, schema_of


class ChannelMessageInput(ToolInput):
    message: str = Field(
        description=(
            "The message body (sent verbatim). It must make sense on its own — a channel "
            "without a title slot shows the message alone."
        )
    )
    title: Optional[str] = Field(
        default=None,
        description=(
            "Optional subject line, e.g. 'Overdue vest: KSTL'. Shown only where the channel "
            "has a title slot (the in-app feed), never added to the message — so put any "
            "fact the reader needs in the message too."
        ),
    )


class TelegramMessageInput(ChannelMessageInput):
    artifact_id: Optional[str] = Field(
        default=None,
        description=(
            "Attach an artifact you created with create_artifact (its artifact_id) as a "
            "file. The message becomes the file's caption — keep it to a few lines; the "
            "artifact carries the detail."
        ),
    )


def _send_result(delivered: dict[str, dict], copied: bool = False) -> str:
    """``ok`` means the message got there. A channel swallows its own send failures and reports
    ``sent: 0``, so an unconditional ``ok: true`` let an unattended run read a lost message as a
    success. A file the turn already sent has got there, so that skip still counts. A copy on
    the iPhone is reported beside it, never as the named channel's own success."""
    reached = any(
        result.get("sent") or result.get("skipped") == "already_sent_this_turn"
        for result in delivered.values()
    )
    payload: dict = {"ok": bool(reached), "delivered": delivered}
    if copied:
        payload["copied_to_iphone"] = True
    return json.dumps(payload, ensure_ascii=False)


async def _send_to_channel(channel: str, input_data: dict) -> tuple[str, None]:
    from backend.core.errors import OpenNetWorthError
    from backend.services.notify import notify as send_notification
    from backend.services.notify import notify_document
    from backend.services.owner_message import copy_to_phone

    message = input_data.get("message") or ""
    artifact_id = (input_data.get("artifact_id") or "").strip()
    if artifact_id:
        try:
            delivered = await notify_document(
                artifact_id,
                message,
                channels=[channel],
                title=input_data.get("title"),
            )
        except OpenNetWorthError as exc:
            return json.dumps({"error": exc.message or str(exc)}), None
        return _send_result(delivered, await copy_to_phone(message, artifact_id)), None

    delivered = await send_notification(
        message,
        channels=[channel],
        title=input_data.get("title"),
    )
    return _send_result(delivered, await copy_to_phone(message)), None


@tool(
    "telegram_send_message",
    description=(
        "Send a message to the user's Telegram right now — it reaches them out-of-band. The "
        "message is sent verbatim, so include any currency symbols / formatting yourself. "
        "Pass artifact_id to deliver "
        "a create_artifact document (a report) as a file, with the message as its caption."
    ),
    input_schema=schema_of(TelegramMessageInput, tool_name="telegram_send_message"),
    mutates=("notification_log",),
    external_effect=True,
    connector="telegram",
)
async def telegram_send_message(input_data: dict):
    return await _send_to_channel("telegram", input_data)


@tool(
    "webhook_send_message",
    description=(
        "Send a message to the user's configured webhook right now — it reaches them "
        "out-of-band. The message is sent verbatim, so include any currency symbols / "
        "formatting yourself."
    ),
    input_schema=schema_of(ChannelMessageInput, tool_name="webhook_send_message"),
    mutates=("notification_log",),
    external_effect=True,
    connector="webhook",
)
async def webhook_send_message(input_data: dict):
    return await _send_to_channel("webhook", input_data)


_NOTIFY_USER_OFF = (
    "notify_user is switched off on this install. Use telegram_send_message or "
    "webhook_send_message instead."
)


def _notify_user_off() -> Optional[str]:
    """The refusal while flag ``notify_user`` is off (as the paper-trading tools refuse), else
    ``None``. The flag also keeps the tool out of the offer (``catalog.FLAGGED_TOOLS``)."""
    from backend.services.notify_routes import lucius_enabled

    return None if lucius_enabled() else _NOTIFY_USER_OFF


class NotifyUserInput(ToolInput):
    message: str = Field(description="The message, sent verbatim.")
    artifact_id: Optional[str] = Field(
        default=None, description="A report's artifact_id from create_artifact."
    )


@tool(
    "notify_user",
    description=(
        "Message the user where they chose to hear from you: their iPhone, Telegram, webhook "
        "or email. Use this for every message, reminder, alert or report you send them, unless "
        "they named a channel. Open with the point: a phone shows only the first lines. Pass "
        "artifact_id to send a report you created; the message goes with it. in_app_only means "
        "they have nothing connected outside the app."
    ),
    input_schema=schema_of(NotifyUserInput, tool_name="notify_user"),
    mutates=("notification_log",),
    external_effect=True,
)
async def notify_user(input_data: dict):
    from backend.core.errors import OpenNetWorthError
    from backend.services.owner_message import send_to_owner

    off = _notify_user_off()
    if off:
        return json.dumps({"error": off}), None
    message = input_data.get("message") or ""
    if not message.strip() and not (input_data.get("artifact_id") or "").strip():
        return json.dumps({"error": "message is required: write what the user should read."}), None
    try:
        result = await send_to_owner(message, input_data.get("artifact_id"))
    except OpenNetWorthError as exc:
        return json.dumps({"error": exc.message or str(exc)}), None
    return json.dumps(result, ensure_ascii=False), None
