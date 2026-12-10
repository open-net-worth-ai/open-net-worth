"""The push relay's two calls this server makes (``push_relay/`` in this repo,
``docs/design/mobile/PUSH_RELAY.md`` §2 and §4). The relay sees ciphertext, a registration id
and the per-phone send token; nothing here tells it who the owner is.
"""

from __future__ import annotations

import logging
from typing import Optional

import httpx

from backend.core.errors import ExternalServiceError

_log = logging.getLogger(__name__)

DEFAULT_RELAY_URL = "https://push.opennetworth.ai"
_TIMEOUT = httpx.Timeout(10.0)

# Tests put an ``httpx.MockTransport`` here; a real send uses the network.
transport: Optional[httpx.AsyncBaseTransport] = None


class RegistrationGone(Exception):
    """The relay no longer knows this phone (the app was deleted, or it was unpaired)."""


def _client(base: str) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=base, timeout=_TIMEOUT, follow_redirects=False, transport=transport
    )


async def push(
    base: str, registration_id: str, send_token: str, payload: str, priority: int = 10
) -> None:
    async with _client(base) as client:
        resp = await client.post(
            "/v1/push",
            headers={"Authorization": f"Bearer {send_token}"},
            json={"registration_id": registration_id, "payload": payload, "priority": priority},
        )
    if resp.status_code in (200, 201, 202):
        return
    if resp.status_code == 404:
        raise RegistrationGone(registration_id)
    if resp.status_code == 429:
        raise ExternalServiceError("The push relay is rate limiting this phone; try again later.")
    raise ExternalServiceError(f"The push relay answered {resp.status_code}.")


async def unregister(base: str, registration_id: str, send_token: str) -> None:
    """Best effort: the phone is forgotten here whatever the relay answers."""
    try:
        async with _client(base) as client:
            await client.delete(
                f"/v1/registrations/{registration_id}",
                headers={"Authorization": f"Bearer {send_token}"},
            )
    except httpx.HTTPError as exc:
        _log.info("phone push: relay unregister failed: %s", type(exc).__name__)
