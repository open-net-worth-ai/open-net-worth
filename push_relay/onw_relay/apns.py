"""APNs delivery: provider-token (JWT) signing and the HTTP/2 sender."""

from __future__ import annotations

import base64
import enum
import json
import logging
import time
from pathlib import Path
from typing import Callable, Protocol

import httpx
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature

log = logging.getLogger("onw_relay.apns")

HOSTS = {
    "production": "https://api.push.apple.com",
    "sandbox": "https://api.sandbox.push.apple.com",
}
TOKEN_TTL_SECONDS = 50 * 60
EXPIRATION_SECONDS = 24 * 3600
# Apple answers these 400 reasons for a token that will never work again.
_DEAD_TOKEN_REASONS = {"BadDeviceToken", "DeviceTokenNotForTopic"}


class ApnsOutcome(enum.Enum):
    DELIVERED = "delivered"
    GONE = "gone"
    FAILED = "failed"


class ApnsSender(Protocol):
    async def send(
        self, *, token: str, environment: str, priority: int, payload: str
    ) -> ApnsOutcome: ...


def build_body(payload: str) -> bytes:
    """The constant visible alert plus the opaque ciphertext; nothing else."""
    body = {
        "aps": {
            "alert": {"title": "Open Net Worth", "body": "New notification"},
            "mutable-content": 1,
            "sound": "default",
        },
        "e": payload,
        "v": 1,
    }
    return json.dumps(body, separators=(",", ":")).encode("utf-8")


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


class ApnsJwtProvider:
    """Signs the ES256 provider token and reuses it; Apple rejects refreshes more often than
    every 20 minutes and tokens older than 60."""

    def __init__(
        self,
        key: ec.EllipticCurvePrivateKey,
        key_id: str,
        team_id: str,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._key = key
        self._header = _b64url(
            json.dumps({"alg": "ES256", "kid": key_id}, separators=(",", ":")).encode()
        )
        self._team_id = team_id
        self._clock = clock
        self._token: str | None = None
        self._issued_at = 0.0

    @classmethod
    def from_p8(cls, path: Path, key_id: str, team_id: str) -> "ApnsJwtProvider":
        key = serialization.load_pem_private_key(path.read_bytes(), password=None)
        if not isinstance(key, ec.EllipticCurvePrivateKey):
            raise ValueError("APNs key must be an EC key")
        return cls(key, key_id, team_id)

    def token(self) -> str:
        now = self._clock()
        if self._token is None or now - self._issued_at >= TOKEN_TTL_SECONDS:
            iat = int(now)
            claims = _b64url(
                json.dumps({"iss": self._team_id, "iat": iat}, separators=(",", ":")).encode()
            )
            signing_input = f"{self._header}.{claims}".encode("ascii")
            r, s = decode_dss_signature(self._key.sign(signing_input, ec.ECDSA(hashes.SHA256())))
            signature = _b64url(r.to_bytes(32, "big") + s.to_bytes(32, "big"))
            self._token = f"{self._header}.{claims}.{signature}"
            self._issued_at = now
        return self._token

    def invalidate(self) -> None:
        self._token = None


class HttpxApnsSender:
    def __init__(
        self,
        jwt: ApnsJwtProvider,
        topic: str,
        clock: Callable[[], float] = time.time,
        transport: httpx.AsyncBaseTransport | None = None,
        timeout: float = 10.0,
    ) -> None:
        self._jwt = jwt
        self._topic = topic
        self._clock = clock
        # httpx logs every request URL at INFO, and the URL carries the device token.
        for name in ("httpx", "httpcore"):
            logging.getLogger(name).setLevel(logging.WARNING)
        self._client = httpx.AsyncClient(http2=True, transport=transport, timeout=timeout)

    async def aclose(self) -> None:
        await self._client.aclose()

    async def send(
        self, *, token: str, environment: str, priority: int, payload: str
    ) -> ApnsOutcome:
        headers = {
            "authorization": f"bearer {self._jwt.token()}",
            "apns-topic": self._topic,
            "apns-push-type": "alert",
            "apns-priority": str(priority),
            "apns-expiration": str(int(self._clock()) + EXPIRATION_SECONDS),
            "content-type": "application/json",
        }
        try:
            resp = await self._client.post(
                f"{HOSTS[environment]}/3/device/{token}",
                content=build_body(payload),
                headers=headers,
            )
        except httpx.HTTPError as exc:
            log.warning("apns request failed: %s", type(exc).__name__)
            return ApnsOutcome.FAILED
        if resp.status_code == 200:
            return ApnsOutcome.DELIVERED
        reason = _reason(resp)
        if resp.status_code == 410 or (resp.status_code == 400 and reason in _DEAD_TOKEN_REASONS):
            return ApnsOutcome.GONE
        if resp.status_code == 403:
            self._jwt.invalidate()
        log.warning("apns refused: status=%s reason=%s", resp.status_code, reason)
        return ApnsOutcome.FAILED


def _reason(resp: httpx.Response) -> str:
    try:
        reason = resp.json().get("reason", "")
    except (ValueError, AttributeError):
        return ""
    return reason if isinstance(reason, str) and len(reason) < 64 else ""
