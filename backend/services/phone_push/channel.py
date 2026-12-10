"""The ``phone_push`` notify channel: a notification fanned out to every channel
(``services.notify``) also reaches the paired iPhones, sealed for each.

Registered at import (``services.notify`` imports this module), like the in-app channel. With the
flag off or no phone paired it answers ``skipped`` and sends nothing.
"""

from __future__ import annotations

from backend.core.channels import register_channel
from backend.services.phone_push import envelope, service

CHANNEL = "phone_push"


async def _send(message: str, title: str | None = None) -> dict:
    body = message.strip()
    subject = (title or "").strip() or "Open Net Worth"
    if not body:
        body, subject = subject, "Open Net Worth"
    return await service.deliver(envelope.PushContent(kind="alert", title=subject, body=body))


register_channel(CHANNEL, _send)
