"""The ``phone_push`` notify channel: a notification fanned out to every channel
(``services.notify``) also reaches the paired iPhones, sealed for each.

Registered at import (``services.notify`` imports this module), like the in-app channel. With the
flag off or no phone paired it answers ``skipped`` and sends nothing.
"""

from __future__ import annotations

from backend.core.channels import register_channel
from backend.services.phone_push import envelope, plain, service

CHANNEL = "phone_push"


async def _send(message: str, title: str | None = None, open: dict[str, str] | None = None) -> dict:
    """``open`` names what a tap opens; ``notify`` passes one only with flag ``notify_user`` on,
    which also makes the body plain text (a phone shows markdown marks as they are)."""
    from backend.services.notify_routes import lucius_enabled

    body = message.strip()
    subject = (title or "").strip() or "Open Net Worth"
    if body and lucius_enabled():
        body = plain.for_phone(body, subject) or body
    if not body:
        body, subject = subject, "Open Net Worth"
    content = envelope.PushContent(kind="alert", title=subject, body=body, open=open or None)
    return await service.deliver(content)


register_channel(CHANNEL, _send)
