import base64
import hashlib
import re
from pathlib import Path

import pytest
from attest_fixtures import APP_ID, Authority, build_attestation
from fastapi.testclient import TestClient
from onw_relay.apns import ApnsOutcome
from onw_relay.app import MAX_PAYLOAD_BYTES, create_app
from onw_relay.attest import AttestationVerifier
from onw_relay.config import Settings
from onw_relay.store import Store

APNS_TOKEN = "ab" * 32


class FakeSender:
    def __init__(self):
        self.calls = []
        self.outcome = ApnsOutcome.DELIVERED

    async def send(self, **kwargs):
        self.calls.append(kwargs)
        return self.outcome


class Clock:
    def __init__(self):
        self.now = 1_800_000_000.0

    def __call__(self):
        return self.now


class Relay:
    def __init__(self, **limits):
        team, bundle = APP_ID.split(".", 1)
        self.settings = Settings(
            apns_key_path=Path("k"),
            apns_key_id="K",
            attest_root_path=Path("r"),
            team_id=team,
            bundle_id=bundle,
            **limits,
        )
        self.authority = Authority()
        self.sender = FakeSender()
        self.store = Store(":memory:")
        self.clock = Clock()
        verifier = AttestationVerifier(self.authority.root_cert, APP_ID)
        app = create_app(self.settings, verifier, self.sender, self.store, clock=self.clock)
        self.http = TestClient(app)

    def challenge(self) -> str:
        resp = self.http.post("/v1/challenge", json={})
        assert resp.status_code == 200
        return resp.json()["challenge"]

    def register_body(self, challenge=None, environment="sandbox", **attest_kwargs):
        challenge = challenge or self.challenge()
        key_id, att = build_attestation(
            self.authority, challenge, environment=environment, **attest_kwargs
        )
        return {
            "apns_token": APNS_TOKEN,
            "environment": environment,
            "app_attest": {"key_id": key_id, "attestation": att, "challenge": challenge},
        }

    def register(self, **kwargs) -> dict:
        resp = self.http.post("/v1/registrations", json=self.register_body(**kwargs))
        assert resp.status_code == 201, resp.text
        return resp.json()

    def push(self, reg, payload=None, priority=10, token=None, headers=None):
        payload = payload or base64.urlsafe_b64encode(b"c" * 64).rstrip(b"=").decode()
        headers = {"Authorization": f"Bearer {token or reg['send_token']}", **(headers or {})}
        return self.http.post(
            "/v1/push",
            headers=headers,
            json={
                "registration_id": reg["registration_id"],
                "payload": payload,
                "priority": priority,
            },
        )


@pytest.fixture
def relay():
    return Relay()


def b64url(n: int) -> str:
    return base64.urlsafe_b64encode(b"x" * n).rstrip(b"=").decode()


def test_registration_happy_path(relay):
    reg = relay.register()
    assert re.fullmatch(r"reg_[a-z2-7]{26}", reg["registration_id"])
    assert re.fullmatch(r"[A-Za-z0-9_-]{43}", reg["send_token"])
    stored = relay.store.get_registration(reg["registration_id"])
    assert stored.apns_token == APNS_TOKEN and stored.environment == "sandbox"
    assert stored.token_hash == hashlib.sha256(reg["send_token"].encode()).digest()
    assert reg["send_token"].encode() not in stored.token_hash


def test_challenge_is_single_use(relay):
    challenge = relay.challenge()
    relay.register(challenge=challenge)
    again = relay.http.post("/v1/registrations", json=relay.register_body(challenge=challenge))
    assert again.status_code == 400 and again.json() == {"error": "invalid_challenge"}


def test_challenge_expires_after_five_minutes(relay):
    challenge = relay.challenge()
    relay.clock.now += 301
    resp = relay.http.post("/v1/registrations", json=relay.register_body(challenge=challenge))
    assert resp.status_code == 400 and resp.json()["error"] == "invalid_challenge"


def test_unknown_challenge_refused(relay):
    resp = relay.http.post("/v1/registrations", json=relay.register_body(challenge="never-issued"))
    assert resp.status_code == 400


def test_failed_attestation_spends_the_challenge(relay):
    challenge = relay.challenge()
    bad = relay.register_body(challenge=challenge, sign_count=3)
    assert relay.http.post("/v1/registrations", json=bad).json() == {"error": "attestation_failed"}
    assert relay.http.post("/v1/registrations", json=bad).status_code == 400
    assert relay.store.count_registrations() == 0


def test_attestation_from_another_root_refused(relay):
    other = Authority()
    challenge = relay.challenge()
    key_id, att = build_attestation(other, challenge)
    body = {
        "apns_token": APNS_TOKEN,
        "environment": "sandbox",
        "app_attest": {"key_id": key_id, "attestation": att, "challenge": challenge},
    }
    assert relay.http.post("/v1/registrations", json=body).status_code == 403


@pytest.mark.parametrize(
    "mutate",
    [
        lambda b: b.pop("apns_token"),
        lambda b: b.update(apns_token="not-hex"),
        lambda b: b.update(apns_token="ab"),
        lambda b: b.update(environment="staging"),
        lambda b: b.pop("app_attest"),
        lambda b: b["app_attest"].pop("challenge"),
        lambda b: b.update(apns_token=123),
    ],
)
def test_malformed_registration_is_400(relay, mutate):
    body = relay.register_body()
    mutate(body)
    resp = relay.http.post("/v1/registrations", json=body)
    assert resp.status_code == 400 and resp.json() == {"error": "malformed_request"}


def test_non_json_and_oversized_bodies_are_400(relay):
    assert relay.http.post("/v1/registrations", content=b"{nope").status_code == 400
    assert (
        relay.http.post(
            "/v1/push", headers={"Authorization": "Bearer x"}, content=b"x" * 40_000
        ).status_code
        == 400
    )


def test_push_is_forwarded_untouched(relay):
    reg = relay.register()
    payload = b64url(100)
    resp = relay.push(reg, payload=payload, priority=5)
    assert resp.status_code == 202
    assert relay.sender.calls == [
        {"token": APNS_TOKEN, "environment": "sandbox", "priority": 5, "payload": payload}
    ]


def test_production_registration_sends_to_production(relay):
    reg = relay.register(environment="production")
    relay.push(reg)
    assert relay.sender.calls[0]["environment"] == "production"


def test_wrong_token_and_unknown_registration_look_identical(relay):
    reg = relay.register()
    wrong = relay.push(reg, token="x" * 43)
    unknown = relay.push({"registration_id": "reg_" + "a" * 26, "send_token": reg["send_token"]})
    malformed_id = relay.push({"registration_id": "nope", "send_token": reg["send_token"]})
    assert wrong.status_code == unknown.status_code == malformed_id.status_code == 404
    assert wrong.content == unknown.content == malformed_id.content
    assert relay.sender.calls == []


def test_push_needs_a_bearer_token(relay):
    reg = relay.register()
    body = {"registration_id": reg["registration_id"], "payload": b64url(10), "priority": 10}
    assert relay.http.post("/v1/push", json=body).status_code == 401
    assert (
        relay.http.post("/v1/push", json=body, headers={"Authorization": "Basic abc"}).status_code
        == 401
    )


def test_payload_limits(relay):
    reg = relay.register()
    assert relay.push(reg, payload=b64url(MAX_PAYLOAD_BYTES)).status_code == 202
    assert relay.push(reg, payload=b64url(MAX_PAYLOAD_BYTES + 1)).status_code == 400
    assert relay.push(reg, payload="not base64 !!").status_code == 400
    assert relay.push(reg, payload="A").status_code == 400
    assert len(relay.sender.calls) == 1


@pytest.mark.parametrize("priority", [7, 0, "10", True, None])
def test_priority_must_be_10_or_5(relay, priority):
    reg = relay.register()
    assert relay.push(reg, priority=priority).status_code == 400


def test_per_registration_rate_limit_and_refill(relay):
    reg = relay.register()
    assert [relay.push(reg).status_code for _ in range(20)] == [202] * 20
    limited = relay.push(reg)
    assert limited.status_code == 429 and "retry-after" in limited.headers
    relay.clock.now += 30
    assert relay.push(reg).status_code == 202
    assert relay.push(reg).status_code == 429


def test_wrong_token_cannot_drain_a_registrations_bucket(relay):
    reg = relay.register()
    for _ in range(50):
        assert relay.push(reg, token="y" * 43).status_code == 404
    assert relay.push(reg).status_code == 202


def test_source_ip_rate_limit():
    relay = Relay(ip_push_burst=3, ip_push_rate_per_hour=60)
    reg = relay.register()
    assert [relay.push(reg).status_code for _ in range(4)] == [202, 202, 202, 429]
    other = relay.push(reg, headers={"X-Forwarded-For": "203.0.113.9"})
    assert other.status_code == 429  # proxy headers are ignored unless hops are configured


def test_forwarded_for_used_when_proxy_hops_configured():
    relay = Relay(ip_push_burst=1, ip_push_rate_per_hour=60, trusted_proxy_hops=1)
    reg = relay.register()
    assert (
        relay.push(reg, headers={"X-Forwarded-For": "198.51.100.1, 203.0.113.1"}).status_code == 202
    )
    assert (
        relay.push(reg, headers={"X-Forwarded-For": "198.51.100.1, 203.0.113.1"}).status_code == 429
    )
    assert (
        relay.push(reg, headers={"X-Forwarded-For": "198.51.100.1, 203.0.113.2"}).status_code == 202
    )


def test_registration_endpoints_are_ip_limited():
    relay = Relay(ip_register_burst=2, ip_register_rate_per_hour=60)
    assert relay.http.post("/v1/challenge", json={}).status_code == 200
    assert relay.http.post("/v1/challenge", json={}).status_code == 200
    assert relay.http.post("/v1/challenge", json={}).status_code == 429


def test_apns_gone_deletes_registration_and_answers_404(relay):
    reg = relay.register()
    relay.sender.outcome = ApnsOutcome.GONE
    assert relay.push(reg).status_code == 404
    assert relay.store.get_registration(reg["registration_id"]) is None
    relay.sender.outcome = ApnsOutcome.DELIVERED
    assert relay.push(reg).status_code == 404
    assert len(relay.sender.calls) == 1


def test_apns_failure_is_502_and_keeps_the_registration(relay):
    reg = relay.register()
    relay.sender.outcome = ApnsOutcome.FAILED
    assert relay.push(reg).status_code == 502
    assert relay.store.get_registration(reg["registration_id"]) is not None


def test_delete_registration(relay):
    reg = relay.register()
    url = f"/v1/registrations/{reg['registration_id']}"
    assert (
        relay.http.delete(url, headers={"Authorization": "Bearer " + "z" * 43}).status_code == 404
    )
    assert relay.http.delete(url).status_code == 401
    assert (
        relay.http.delete(url, headers={"Authorization": f"Bearer {reg['send_token']}"}).status_code
        == 204
    )
    assert relay.push(reg).status_code == 404
    assert (
        relay.http.delete(url, headers={"Authorization": f"Bearer {reg['send_token']}"}).status_code
        == 404
    )


def test_healthz_reports_only_aggregates(relay):
    reg = relay.register()
    relay.push(reg)
    relay.push(reg, token="q" * 43)
    health = relay.http.get("/healthz")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "ok" and body["registrations"] == 1
    assert body["counters"]["pushes_accepted"] == 1 and body["counters"]["client_errors"] == 1
    assert APNS_TOKEN not in health.text and reg["registration_id"] not in health.text


def test_docs_are_not_exposed(relay):
    assert relay.http.get("/docs").status_code == 404
    assert relay.http.get("/openapi.json").status_code == 404


def test_nothing_secret_is_logged(relay, caplog):
    caplog.set_level("DEBUG")
    reg = relay.register()
    relay.sender.outcome = ApnsOutcome.FAILED
    relay.push(reg)
    relay.register(sign_count=0)
    logged = caplog.text
    assert (
        APNS_TOKEN not in logged
        and reg["send_token"] not in logged
        and reg["registration_id"] not in logged
    )
