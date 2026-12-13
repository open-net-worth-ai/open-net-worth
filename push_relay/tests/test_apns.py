import asyncio
import base64
import json

import httpx
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from onw_relay.apns import ApnsJwtProvider, ApnsOutcome, HttpxApnsSender, build_body


def b64url_decode(part: str) -> bytes:
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


class Clock:
    def __init__(self, now=1_800_000_000.0):
        self.now = now

    def __call__(self):
        return self.now


@pytest.fixture
def key():
    return ec.generate_private_key(ec.SECP256R1())


def test_jwt_claims_and_signature(key):
    jwt = ApnsJwtProvider(key, "KEYID12345", "TEAMID1234", Clock())
    header, claims, sig = jwt.token().split(".")
    assert json.loads(b64url_decode(header)) == {"alg": "ES256", "kid": "KEYID12345"}
    assert json.loads(b64url_decode(claims)) == {"iss": "TEAMID1234", "iat": 1_800_000_000}
    raw = b64url_decode(sig)
    assert len(raw) == 64
    key.public_key().verify(
        encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big")),
        f"{header}.{claims}".encode(),
        ec.ECDSA(hashes.SHA256()),
    )


def test_jwt_is_reused_for_fifty_minutes_then_renewed(key):
    clock = Clock()
    jwt = ApnsJwtProvider(key, "K", "T", clock)
    first = jwt.token()
    clock.now += 49 * 60
    assert jwt.token() == first
    clock.now += 2 * 60
    second = jwt.token()
    assert second != first
    assert json.loads(b64url_decode(second.split(".")[1]))["iat"] == int(clock.now)
    jwt.invalidate()
    clock.now += 1
    assert jwt.token() != second


def make_sender(key, handler, clock=None):
    clock = clock or Clock()
    jwt = ApnsJwtProvider(key, "K", "T", clock)
    return HttpxApnsSender(jwt, "example.app", clock, transport=httpx.MockTransport(handler)), jwt


def send(sender, **overrides):
    args = {"token": "ab" * 32, "environment": "sandbox", "priority": 10, "payload": "Y2lwaGVy"}
    args.update(overrides)
    return asyncio.run(sender.send(**args))


def test_request_shape(key):
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200)

    sender, jwt = make_sender(key, handler)
    assert send(sender, priority=5) is ApnsOutcome.DELIVERED
    req = seen[0]
    assert str(req.url) == f"https://api.sandbox.push.apple.com/3/device/{'ab' * 32}"
    assert req.method == "POST"
    assert req.headers["apns-push-type"] == "alert"
    assert req.headers["apns-priority"] == "5"
    assert req.headers["apns-topic"] == "example.app"
    assert req.headers["apns-expiration"] == str(1_800_000_000 + 24 * 3600)
    assert req.headers["authorization"] == f"bearer {jwt.token()}"
    assert json.loads(req.content) == {
        "aps": {
            "alert": {"title": "Open Net Worth", "body": "New notification"},
            "mutable-content": 1,
            "sound": "default",
        },
        "e": "Y2lwaGVy",
        "v": 1,
    }


def test_production_host(key):
    seen = []
    sender, _ = make_sender(key, lambda r: seen.append(r) or httpx.Response(200))
    send(sender, environment="production")
    assert seen[0].url.host == "api.push.apple.com"


@pytest.mark.parametrize(
    "status,body,outcome",
    [
        (410, {"reason": "Unregistered"}, ApnsOutcome.GONE),
        (400, {"reason": "BadDeviceToken"}, ApnsOutcome.GONE),
        (400, {"reason": "DeviceTokenNotForTopic"}, ApnsOutcome.GONE),
        (400, {"reason": "PayloadTooLarge"}, ApnsOutcome.FAILED),
        (400, "not json", ApnsOutcome.FAILED),
        (429, {"reason": "TooManyRequests"}, ApnsOutcome.FAILED),
        (500, {"reason": "InternalServerError"}, ApnsOutcome.FAILED),
    ],
)
def test_outcomes(key, status, body, outcome):
    sender, _ = make_sender(
        key,
        lambda r: (
            httpx.Response(status, json=body)
            if isinstance(body, dict)
            else httpx.Response(status, content=b"not json")
        ),
    )
    assert send(sender) is outcome


def test_network_error_is_a_failure(key):
    def handler(request):
        raise httpx.ConnectError("down")

    sender, _ = make_sender(key, handler)
    assert send(sender) is ApnsOutcome.FAILED


def test_rejected_provider_token_is_renewed_on_next_send(key):
    clock = Clock()
    responses = iter(
        [httpx.Response(403, json={"reason": "ExpiredProviderToken"}), httpx.Response(200)]
    )
    tokens = []

    def handler(request):
        tokens.append(request.headers["authorization"])
        return next(responses)

    sender, _ = make_sender(key, handler, clock)
    assert send(sender) is ApnsOutcome.FAILED
    clock.now += 1
    assert send(sender) is ApnsOutcome.DELIVERED
    assert tokens[0] != tokens[1]


def test_body_is_constant_apart_from_payload():
    assert json.loads(build_body("x"))["aps"] == json.loads(build_body("different"))["aps"]


def test_device_token_never_reaches_the_log(key, caplog):
    caplog.set_level("DEBUG")
    sender, _ = make_sender(key, lambda r: httpx.Response(400, json={"reason": "BadDeviceToken"}))
    send(sender)
    assert "ab" * 32 not in caplog.text
