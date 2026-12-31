"""How a run reads the shipped "message me" wording while flag ``notify_user`` lives.

Nothing stored is rewritten: the adapter passes a run's instructions and Always allowed list
through these on copies, so the shipped wording reads as notify_user and anything the owner
wrote or changed reads exactly as written. Screens and Lucius read the same text (``shown``). When the flag is removed, the stored rows are
rewritten once and this module goes (spec "Existing data, when the flag is removed").
"""

from __future__ import annotations

NOTIFY_USER = "notify_user"

_SENTENCES: tuple[tuple[str, str], ...] = (
    # The five starter Automations (default_automations.json).
    (
        "Send it on Telegram, or by webhook if that's what I use; if I have neither, show it here.",
        "Send it to me wherever I've chosen to hear from you; if I haven't set that up, "
        "show it here.",
    ),
    # Vest and coupon reminders (automations/service.py).
    ("telegram_send_message or webhook_send_message (whichever is available)", NOTIFY_USER),
    # Option expiry sweep (services/options.py).
    (
        "(via telegram_send_message or webhook_send_message, whichever is configured)",
        f"(via {NOTIFY_USER})",
    ),
    # A commitment reminder (frontend commitments/detailMutations.ts).
    (
        "Send this message to the user through all registered notification channels:",
        f"Send this message to the user with {NOTIFY_USER}:",
    ),
)

_SHIPPED_TOOL_SETS = (
    ("telegram_send_message", "webhook_send_message"),
    ("update_option", "telegram_send_message", "webhook_send_message"),
)
_REMINDER_TOOLS = ["notify"]
_SOURCE = "Open Net Worth"


def instructions(text: str) -> str:
    """``text`` with each shipped sentence swapped for its notify_user one."""
    if not isinstance(text, str):
        return text
    for old, new in _SENTENCES:
        text = text.replace(old, new)
    return text


def shown(automation: dict) -> dict:
    """``automation`` as a screen or Lucius reads it: the instructions its run will follow, so
    the text never says Telegram while the message goes where the owner chose. A copy; the
    stored row keeps its text. Flag off: the row itself."""
    if not _on() or not isinstance(automation.get("instructions"), str):
        return automation
    return {**automation, "instructions": instructions(automation["instructions"])}


def keep_stored(changes: dict, existing: dict) -> dict:
    """``changes`` without the new wording a caller only echoed back: an editor that shows
    ``shown`` text and saves another field must not rewrite the stored instructions."""
    stored, sent = existing.get("instructions"), changes.get("instructions")
    if not isinstance(stored, str) or not isinstance(sent, str) or not _on():
        return changes
    read = instructions(stored)
    if read == stored or sent.strip() != read.strip():
        return changes
    return {**changes, "instructions": stored}


def _on() -> bool:
    from backend.services.notify_routes import lucius_enabled

    return lucius_enabled()


def allowed(entries: list) -> list:
    """A copy of ``entries`` where a shipped "message me" entry also allows notify_user and a
    commitment reminder's ``["notify"]`` reads ``["notify_user"]``. Every other entry,
    malformed ones included, is passed through as it is."""
    return [_entry(entry) for entry in entries or []]


def _entry(entry):
    if not isinstance(entry, dict) or entry.get("src") != _SOURCE:
        return entry
    tools = entry.get("tools")
    if not isinstance(tools, list) or not all(isinstance(tool, str) for tool in tools):
        return entry
    if tools == _REMINDER_TOOLS:
        return {**entry, "tools": [NOTIFY_USER]}
    if any(sorted(tools) == sorted(shipped) for shipped in _SHIPPED_TOOL_SETS):
        return {**entry, "tools": [*tools, NOTIFY_USER]}
    return entry
