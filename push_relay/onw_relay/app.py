"""The relay's HTTP surface."""

from __future__ import annotations

import base64
import binascii
import hmac
import logging
import re
import secrets
import time
from typing import Callable, Literal, TypeVar

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from starlette.types import Lifespan

from .apns import ApnsOutcome, ApnsSender
from .attest import AttestationError, AttestationVerifier
from .config import Settings
from .ratelimit import TokenBuckets
from .store import Registration, Store, hash_token

log = logging.getLogger("onw_relay")

MAX_BODY_BYTES = 32 * 1024
# APNs caps a body at 4096 bytes; base64 of this plus the constant envelope stays under it.
MAX_PAYLOAD_BYTES = 2900
CHALLENGE_TTL_SECONDS = 300
MAX_OPEN_CHALLENGES = 20_000
_ABSENT_HASH = hash_token("absent")
_APNS_TOKEN = re.compile(r"^[0-9a-fA-F]{32,200}$")
_REG_ID = re.compile(r"^reg_[a-z2-7]{26}$")

M = TypeVar("M", bound=BaseModel)


class RelayError(Exception):
    def __init__(self, status: int, code: str, headers: dict[str, str] | None = None) -> None:
        super().__init__(code)
        self.status, self.code, self.headers = status, code, headers or {}


class _Body(BaseModel):
    model_config = ConfigDict(strict=True)


class AppAttestIn(_Body):
    key_id: str = Field(min_length=1, max_length=256)
    attestation: str = Field(min_length=1, max_length=24_000)
    challenge: str = Field(min_length=1, max_length=256)


class RegisterIn(_Body):
    apns_token: str
    environment: Literal["sandbox", "production"]
    app_attest: AppAttestIn

    @field_validator("apns_token")
    @classmethod
    def _hex_token(cls, value: str) -> str:
        if not _APNS_TOKEN.match(value):
            raise ValueError("apns_token must be hex")
        return value.lower()


class PushIn(_Body):
    registration_id: str = Field(max_length=64)
    payload: str = Field(min_length=1, max_length=8192)
    priority: Literal[10, 5]


class Counters:
    NAMES = (
        "registrations_created",
        "registrations_deleted",
        "registrations_gone",
        "pushes_accepted",
        "client_errors",
        "server_errors",
        "rate_limited",
    )

    def __init__(self) -> None:
        self._values = dict.fromkeys(self.NAMES, 0)

    def bump(self, name: str) -> None:
        self._values[name] += 1

    def snapshot(self) -> dict[str, int]:
        return dict(self._values)


def decode_payload(payload: str) -> bytes:
    """b64url (padding optional) -> bytes, within the size the relay will forward."""
    try:
        raw = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
    except (binascii.Error, ValueError):
        raise RelayError(400, "malformed_payload") from None
    if not raw or len(raw) > MAX_PAYLOAD_BYTES:
        raise RelayError(400, "payload_size")
    return raw


async def _read_model(request: Request, model: type[M]) -> M:
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_BODY_BYTES:
        raise RelayError(400, "body_too_large")
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_BODY_BYTES:
            raise RelayError(400, "body_too_large")
        chunks.append(chunk)
    try:
        return model.model_validate_json(b"".join(chunks))
    except ValidationError:
        raise RelayError(400, "malformed_request") from None


def _bearer(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 128:
        raise RelayError(401, "unauthorized")
    return token


def create_app(
    settings: Settings,
    verifier: AttestationVerifier,
    sender: ApnsSender,
    store: Store,
    clock: Callable[[], float] = time.time,
    lifespan: Lifespan | None = None,
) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    counters = Counters()
    per_registration = TokenBuckets(
        settings.registration_rate_per_hour, settings.registration_burst, clock
    )
    ip_push = TokenBuckets(settings.ip_push_rate_per_hour, settings.ip_push_burst, clock)
    ip_register = TokenBuckets(
        settings.ip_register_rate_per_hour, settings.ip_register_burst, clock
    )

    def source_ip(request: Request) -> str:
        hops = settings.trusted_proxy_hops
        if hops:
            forwarded = [
                p.strip()
                for p in request.headers.get("x-forwarded-for", "").split(",")
                if p.strip()
            ]
            if len(forwarded) >= hops:
                return forwarded[-hops]
        return request.client.host if request.client else "unknown"

    def throttle(bucket: TokenBuckets, key: str) -> None:
        if not bucket.allow(key):
            counters.bump("rate_limited")
            raise RelayError(429, "rate_limited", {"Retry-After": "60"})

    def authenticate(registration_id: str, token: str) -> Registration:
        # Unknown id and wrong token take the same path and answer identically.
        reg = store.get_registration(registration_id) if _REG_ID.match(registration_id) else None
        matches = hmac.compare_digest(hash_token(token), reg.token_hash if reg else _ABSENT_HASH)
        if reg is None or not matches:
            raise RelayError(404, "not_found")
        return reg

    @app.exception_handler(RelayError)
    async def _relay_error(_: Request, exc: RelayError) -> JSONResponse:
        if exc.status >= 500:
            counters.bump("server_errors")
        elif exc.status != 429:
            counters.bump("client_errors")
        return JSONResponse({"error": exc.code}, status_code=exc.status, headers=exc.headers)

    @app.post("/v1/challenge")
    async def challenge(request: Request) -> dict[str, str]:
        throttle(ip_register, source_ip(request))
        value = secrets.token_urlsafe(32)
        now = int(clock())
        if not store.add_challenge(value, now + CHALLENGE_TTL_SECONDS, now, MAX_OPEN_CHALLENGES):
            raise RelayError(429, "busy", {"Retry-After": "60"})
        return {"challenge": value}

    @app.post("/v1/registrations", status_code=201)
    async def register(request: Request) -> dict[str, str]:
        throttle(ip_register, source_ip(request))
        body = await _read_model(request, RegisterIn)
        if not store.consume_challenge(body.app_attest.challenge, int(clock())):
            raise RelayError(400, "invalid_challenge")
        try:
            verifier.verify(
                key_id=body.app_attest.key_id,
                attestation=body.app_attest.attestation,
                challenge=body.app_attest.challenge,
                environment=body.environment,
            )
        except AttestationError as exc:
            log.warning("attestation refused: %s", exc.reason)
            raise RelayError(403, "attestation_failed") from None
        registration_id = (
            "reg_" + base64.b32encode(secrets.token_bytes(16)).decode().rstrip("=").lower()
        )
        send_token = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode()
        store.add_registration(
            Registration(
                registration_id,
                body.apns_token,
                body.environment,
                hash_token(send_token),
                int(clock()),
            )
        )
        counters.bump("registrations_created")
        return {"registration_id": registration_id, "send_token": send_token}

    @app.post("/v1/push", status_code=202)
    async def push(request: Request) -> dict[str, str]:
        throttle(ip_push, source_ip(request))
        token = _bearer(request)
        body = await _read_model(request, PushIn)
        decode_payload(body.payload)
        reg = authenticate(body.registration_id, token)
        throttle(per_registration, reg.registration_id)
        outcome = await sender.send(
            token=reg.apns_token,
            environment=reg.environment,
            priority=body.priority,
            payload=body.payload,
        )
        if outcome is ApnsOutcome.GONE:
            store.delete_registration(reg.registration_id)
            counters.bump("registrations_gone")
            raise RelayError(404, "not_found")
        if outcome is ApnsOutcome.FAILED:
            raise RelayError(502, "apns_unavailable")
        counters.bump("pushes_accepted")
        return {"status": "sent"}

    @app.delete("/v1/registrations/{registration_id}")
    async def delete(registration_id: str, request: Request) -> Response:
        throttle(ip_push, source_ip(request))
        reg = authenticate(registration_id, _bearer(request))
        store.delete_registration(reg.registration_id)
        counters.bump("registrations_deleted")
        return Response(status_code=204)

    @app.get("/healthz")
    async def healthz() -> dict[str, object]:
        return {
            "status": "ok",
            "registrations": store.count_registrations(),
            "counters": counters.snapshot(),
        }

    return app
