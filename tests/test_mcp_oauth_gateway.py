"""Inbound MCP OAuth on Private Cloud (flag ``mcp_oauth``).

Behind the gateway the owner approves with the portal session (fresh within 10 minutes), not a
typed password; the apps' own calls reach the app as ``X-Onw-Gateway-Auth: none``.
Design: .claude/rfcs/private-cloud-mcp-oauth.md.
"""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

import backend.core.config as config
from backend.api.gateway import GatewayTokenMiddleware, _client_ip
from backend.core.feature_flags import override
from tests.mcp_oauth_helpers import (
    CLAUDE_CALLBACK,
    CLAUDE_CLIENT,
    MCP_URL,
    PUBLIC,
    approve,
    build_client,
    claude_doc,
    pkce,
    query,
    reset_env,
    rpc,
    start,
)

GATEWAY_TOKEN = "g" * 40
TOKEN = {"X-Onw-Gateway-Token": GATEWAY_TOKEN}
NONE = {**TOKEN, "X-Onw-Gateway-Auth": "none"}


def _session(started: float | None = None, **extra) -> dict:
    stamp = int(time.time() if started is None else started)
    return {
        **TOKEN,
        "X-Onw-Gateway-Auth": "session",
        "X-Onw-Session-Started": str(stamp),
        "X-Onw-User-Email": "owner@example.com",
        **extra,
    }


@pytest.fixture(autouse=True)
def portal_env(monkeypatch, db_isolated):
    from backend.api import mcp_oauth_server
    from backend.core import ratelimit
    from backend.services.mcp_oauth import clients

    reset_env(monkeypatch, ONW_PUBLIC_URL=PUBLIC, ONW_GATEWAY_TOKEN=GATEWAY_TOKEN)
    clients.reset_cache_for_tests()
    monkeypatch.setattr(clients, "_fetch_cimd", lambda client_id: claude_doc())
    ratelimit.login_limiter.clear()
    mcp_oauth_server.token_limiter.clear()
    with override(mcp_oauth=True):
        yield
    config._settings = None


@pytest.fixture
def client():
    inner = build_client()
    return TestClient(
        GatewayTokenMiddleware(inner.app), follow_redirects=False, client=("10.0.0.5", 4000)
    )


def _flow(client, *, headers=None, started=None):
    """The owner's browser through authorize + consent. Returns the consent response."""
    verifier, challenge = pkce()
    browser = headers or _session(started)
    client.headers.update(browser)
    rid = start(client, challenge)
    res = approve(client, rid, signed_in=False)
    return verifier, rid, res


def _token(client, verifier, code):
    return client.post(
        "/oauth/token",
        headers=NONE,
        data={
            "grant_type": "authorization_code",
            "code": code,
            "code_verifier": verifier,
            "client_id": CLAUDE_CLIENT,
            "redirect_uri": CLAUDE_CALLBACK,
            "resource": MCP_URL,
        },
    )


# ── availability ─────────────────────────────────────────────────────────────────


def test_available_with_no_app_password_and_no_stored_setting():
    from backend.services.mcp_oauth import settings

    state = settings.availability()
    assert state.available, state.reasons
    assert state.public_url_source == "env"


def test_flag_off_is_still_unavailable_behind_the_gateway():
    from backend.services.mcp_oauth import settings

    with override(mcp_oauth=False):
        assert settings.availability().reasons == ("flag_off",)


def test_public_address_comes_only_from_the_env(monkeypatch):
    from backend.db.app_config_store import AppConfigStore
    from backend.services.mcp_oauth import settings

    AppConfigStore().set_mcp_public_url("https://evil.example")
    reset_env(monkeypatch, ONW_GATEWAY_TOKEN=GATEWAY_TOKEN)
    state = settings.availability()
    assert "no_public_url" in state.reasons
    assert settings.public_url() == ""


def test_demo_and_desktop_still_refuse(monkeypatch):
    from backend.services.mcp_oauth import settings

    reset_env(monkeypatch, ONW_PUBLIC_URL=PUBLIC, ONW_GATEWAY_TOKEN=GATEWAY_TOKEN, DEMO_MODE="1")
    assert "demo" in settings.availability().reasons


# ── the whole flow ───────────────────────────────────────────────────────────────


def test_portal_session_approves_and_the_app_then_calls_mcp(client):
    verifier, rid, res = _flow(client)
    assert res.status_code == 200, res.text
    code = query(res.json()["redirect"])["code"]
    tok = _token(client, verifier, code)
    assert tok.status_code == 200, tok.text
    # The app's own call arrives as a pass-through request with only its OAuth token.
    ok = rpc(client, tok.json()["access_token"], "tools/list")
    assert ok.status_code == 200
    client.headers.update(NONE)
    assert rpc(client, tok.json()["access_token"], "tools/list").status_code == 200


def test_consent_page_reports_the_signed_in_owner(client):
    _, challenge = pkce()
    client.headers.update(_session())
    rid = start(client, challenge)
    body = client.get("/api/oauth/consent", params={"request": rid}).json()
    assert body["signed_in"] is True
    assert body["portal_email"] == "owner@example.com"


# ── who may approve ──────────────────────────────────────────────────────────────


def test_a_stale_portal_session_must_sign_in_again(client):
    _, _, res = _flow(client, started=time.time() - 11 * 60)
    assert res.status_code == 401
    assert res.json()["code"] == "fresh_session_required"


def test_a_session_just_inside_the_window_approves(client):
    _, _, res = _flow(client, started=time.time() - 9 * 60)
    assert res.status_code == 200


def test_no_session_start_stamp_cannot_approve(client):
    headers = _session()
    del headers["X-Onw-Session-Started"]
    _, _, res = _flow(client, headers=headers)
    assert res.status_code == 401


def test_a_pass_through_request_cannot_approve_whatever_headers_it_sends(client):
    forged = {**NONE, "X-Onw-Session-Started": str(int(time.time())), "X-Onw-User-Email": "a@b.c"}
    _, _, res = _flow(client, headers=forged)
    assert res.status_code == 401
    assert res.json()["code"] == "fresh_session_required"


def test_deny_never_needs_the_session(client):
    _, challenge = pkce()
    client.headers.update(_session())
    rid = start(client, challenge)
    client.headers.update(NONE)
    res = client.post("/api/oauth/consent", json={"request": rid, "decision": "deny"})
    assert res.status_code == 200
    assert "error=access_denied" in res.json()["redirect"]


def test_cross_site_consent_is_still_refused(client):
    _, challenge = pkce()
    client.headers.update(_session())
    rid = start(client, challenge)
    res = client.post(
        "/api/oauth/consent",
        json={"request": rid, "decision": "allow"},
        headers={"Sec-Fetch-Site": "cross-site"},
    )
    assert res.status_code == 403


def test_the_password_sign_in_route_is_gone(client):
    res = client.post(
        "/api/oauth/consent/sign-in",
        json={"request": "x", "password": "y"},
        headers=_session(),
    )
    assert res.status_code == 404


# ── the gateway still guards everything else ─────────────────────────────────────


@pytest.mark.parametrize(
    "method,path",
    [
        ("GET", "/.well-known/oauth-authorization-server"),
        ("POST", "/oauth/token"),
        ("GET", "/oauth/authorize"),
        ("POST", "/mcp"),
    ],
)
def test_every_oauth_route_still_needs_the_gateway_token(client, method, path):
    assert client.request(method, path).status_code == 403


def test_a_pass_through_request_gets_no_ordinary_api(client):
    assert client.get("/api/ping", headers=NONE).status_code == 401


def test_the_public_address_cannot_be_changed_from_settings(client):
    res = client.put(
        "/api/mcp/oauth/public-url", json={"public_url": "https://x.example"}, headers=_session()
    )
    assert res.status_code == 409


# ── rate limits key on the caller the proxy names ────────────────────────────────


@pytest.mark.parametrize(
    "raw,expected",
    [("203.0.113.9", "203.0.113.9"), ("2001:db8::1", "2001:db8::1"), ("nope", None), ("", None)],
)
def test_client_ip_header_must_be_a_literal_address(raw, expected):
    assert _client_ip(raw) == expected


def test_one_bad_caller_does_not_throttle_another(client):
    bad = {**NONE, "X-Onw-Client-Ip": "198.51.100.1"}
    for _ in range(30):
        client.post("/oauth/token", headers=bad, data={"grant_type": "authorization_code"})
    assert client.post("/oauth/token", headers=bad, data={"grant_type": "x"}).status_code == 429
    other = {**NONE, "X-Onw-Client-Ip": "198.51.100.2"}
    assert client.post("/oauth/token", headers=other, data={"grant_type": "x"}).status_code == 400
