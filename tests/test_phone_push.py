"""iPhone push (flag ``phone_push``): pairing, sealing, the relay calls and the notify channel.

The seal is pinned against a payload the iPhone's own tests open (``PushEnvelopeTests`` in the
iOS repo), so the two sides cannot drift apart; everything else runs against a fake relay.
"""

from __future__ import annotations

import asyncio
import base64
import json

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from fastapi.testclient import TestClient

from backend.api.demo_lockdown import is_demo_locked
from backend.core import config
from backend.core.errors import ConflictError
from backend.db.auth_store import AuthStore
from backend.db.phone_push_store import PhonePushStore
from backend.services import notify
from backend.services.phone_push import envelope, hpke, relay, service
from tests.flags import flags

REG = "reg_" + "b" * 26
GATEWAY_TOKEN = "g" * 40
REG2 = "reg_" + "c" * 26
TOKEN = "A" * 43

# Sealed by the server for the iPhone's tests: a device key and server key made for the test.
IOS_DEVICE_SK = "4070527b0a7c62dfc0e6419559bf774dd1091f365ced246dcab9ab5ba95d5e53"
IOS_SERVER_PK = "c7d62e820774cca18b85ae1ceda6fae62275a81722b56d2cd312c291aedb6f44"
IOS_E = (
    "UxQRBMfvevXj04p9l6jUmteJTdoMgo1WYVB5f49-3QkgehMKua4eZns70BlA4RKgvqabc43iiwqUP9ly4nP7iLh_zN4DG"
    "vvJ799GApzNiaQGo0h_uOiF5OVmtvCYd3ac6svUklulB1ACVCFBJ1JTYKZvWnSiiQewHWUBnSxIjWsC1q9o0m7fcnausX"
    "Ifko8F1GhdKTKy-ZDQGfFBVkRtvVtFx5hPAskVdc7opa2oiUPc51e6GKPzbyX4KYFPOoe333SIvatLbFXWWmYTXyg3IcQ"
    "c98_OQgqDU0JqT_PdDbnwiU9ZmDINMe71PP14rXHXImfYfFI6BWEfc-hNxfgr37zlU5OMIxgpacvQpn9LfmUf-IV-BmXV"
    "gvk33olk87pPIEGjzK1X3hoZMk_P7digLEUt2bpqN6oiEpgyTrqIs2KyQzAoTqcLy5pRyfxPrGIX2mg5_wDcABmoohkew"
    "fVbsVTclkbz65SV3tVo2hUdb1KqBDlt1dhK4cO49w4ipW4Sif3D6Zv-pY4gca5GqpLQjocpLbFwrUJ_XIPsuxKokqbHdh"
    "hk2MbxkQLAT4ZquyZBxd5ROlz3mp7dTj022UIqgzCOA8rMnsS0FUPjVv6TSy2UgIk4VFH9dh-Df6lK9pXY-7YoMU6UBne"
    "19U98-Y3IFa51UY4bRK9Qj_lp2DNb3RfC5IAMqihZ6tTJ3vbDvDfOOfjsWye4DXeyYWDjAFKv9cpVMCa1pL1VH5CU5SRS"
    "k3k"
)


def _b64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _unpad(plain: bytes) -> dict:
    end = plain.rstrip(b"\x00")
    assert end[-1] == 0x80
    return json.loads(end[:-1])


def _open(payload: str, device: X25519PrivateKey, server_pk: str, reg: str = REG) -> dict:
    sender = X25519PublicKey.from_public_bytes(bytes.fromhex(server_pk))
    return _unpad(hpke.open_auth(_b64(payload), device, sender, envelope.info(reg)))


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    # Push is Private Cloud only: these tests run as an instance behind the gateway.
    monkeypatch.setenv("ONW_GATEWAY_TOKEN", GATEWAY_TOKEN)
    config._settings = None
    PhonePushStore().save({})
    yield
    PhonePushStore().save({})
    relay.transport = None
    config._settings = None


def test_a_self_hosted_server_never_offers_push(monkeypatch):
    monkeypatch.delenv("ONW_GATEWAY_TOKEN", raising=False)
    config._settings = None
    with flags(phone_push=True):
        assert service.enabled() is False
        status = service.status()
        assert status["enabled"] is False and status["private_cloud_only"] is True
        with pytest.raises(ConflictError, match="Private Cloud"):
            service.pair(REG, "ab" * 32, "t" * 43, "Test phone")


class FakeRelay:
    def __init__(self, status: int = 202):
        self.status = status
        self.pushes: list[dict] = []
        self.deletes: list[str] = []
        relay.transport = httpx.MockTransport(self.handle)

    def handle(self, request: httpx.Request) -> httpx.Response:
        assert request.headers["Authorization"] == f"Bearer {TOKEN}"
        if request.method == "DELETE":
            self.deletes.append(request.url.path)
            return httpx.Response(204)
        self.pushes.append(json.loads(request.content))
        return httpx.Response(self.status)


def _pair(device: X25519PrivateKey, reg: str = REG) -> str:
    pk = hpke.raw_public(device.public_key()).hex()
    return service.pair(reg, pk, TOKEN, "ACME phone")["server_pk"]


# ── the seal ───────────────────────────────────────────────────────────────────────────────


def test_opens_the_payload_the_iphone_opens():
    device = X25519PrivateKey.from_private_bytes(bytes.fromhex(IOS_DEVICE_SK))
    message = _open(IOS_E, device, IOS_SERVER_PK)
    assert message["title"] == "Budget" and message["seq"] == 7 and message["v"] == 1


def test_only_the_paired_sender_and_registration_open_it():
    device, server = X25519PrivateKey.generate(), X25519PrivateKey.generate()
    sealed = hpke.seal_auth(device.public_key(), server, envelope.info(REG), b"hello")
    assert hpke.open_auth(sealed, device, server.public_key(), envelope.info(REG)) == b"hello"
    stranger = X25519PrivateKey.generate().public_key()
    with pytest.raises(hpke.HpkeOpenError):
        hpke.open_auth(sealed, device, stranger, envelope.info(REG))
    with pytest.raises(hpke.HpkeOpenError):
        hpke.open_auth(sealed, device, server.public_key(), envelope.info(REG2))


def test_padding_hides_the_length_in_three_buckets():
    short = envelope.plaintext(
        envelope.PushContent("alert", "Budget", "Over"), 1, "2026-12-10T08:00:00Z"
    )
    assert len(short) == 512
    assert _unpad(short) == {
        "v": 1,
        "kind": "alert",
        "title": "Budget",
        "body": "Over",
        "seq": 1,
        "ts": "2026-12-10T08:00:00Z",
    }
    medium = envelope.plaintext(envelope.PushContent("alert", "T", "x" * 700), 1, "t")
    assert len(medium) == 1024


def test_a_long_body_is_cut_never_refused():
    content = envelope.PushContent("briefing", "Morning", "ACME é " * 2000, thread="s1")
    plain = envelope.plaintext(content, 3, "2026-12-10T08:00:00Z")
    assert len(plain) == 2048
    message = _unpad(plain)
    assert message["body"].endswith("…") and message["thread"] == "s1"


def test_an_unknown_kind_is_refused():
    with pytest.raises(ValueError):
        envelope.plaintext(envelope.PushContent("payment", "T", "B"), 1, "t")


# ── pairing ────────────────────────────────────────────────────────────────────────────────


def test_off_says_so_and_pairs_nothing():
    with flags(phone_push=False):
        assert service.status() == {
            "enabled": False,
            "relay_url": None,
            "devices": [],
            "private_cloud_only": False,
        }
        client = _client()
        resp = client.post(
            "/api/phone-push/devices",
            json={"registration_id": REG, "device_pk": "0" * 64, "send_token": TOKEN},
        )
        assert resp.status_code == 409
    assert not PhonePushStore().get().get("devices")


def test_pairing_pins_one_server_key_and_lists_the_phone():
    with flags(phone_push=True):
        client = _client()
        pk = hpke.raw_public(X25519PrivateKey.generate().public_key()).hex()
        body = {"registration_id": REG, "device_pk": pk, "send_token": TOKEN, "name": "ACME phone"}
        first = client.post("/api/phone-push/devices", json=body).json()["server_pk"]
        again = client.post("/api/phone-push/devices", json=body).json()["server_pk"]
        assert first == again and len(first) == 64
        status = client.get("/api/phone-push").json()
    assert status["enabled"] and status["relay_url"] == relay.DEFAULT_RELAY_URL
    assert [d["registration_id"] for d in status["devices"]] == [REG]
    assert status["devices"][0]["name"] == "ACME phone"
    assert "send_token" not in status["devices"][0]


@pytest.mark.parametrize(
    "field,value",
    [("registration_id", "reg_UPPER"), ("device_pk", "zz" * 32), ("send_token", "short")],
)
def test_a_malformed_pairing_is_refused(field, value):
    body = {"registration_id": REG, "device_pk": "ab" * 32, "send_token": TOKEN, field: value}
    with flags(phone_push=True):
        assert _client().post("/api/phone-push/devices", json=body).status_code == 422


def test_unpair_forgets_the_phone_and_tells_the_relay():
    fake = FakeRelay()
    with flags(phone_push=True):
        _pair(X25519PrivateKey.generate())
        client = _client()
        assert client.delete(f"/api/phone-push/devices/{REG}").status_code == 204
        assert client.delete(f"/api/phone-push/devices/{REG}").status_code == 404
    assert fake.deletes == [f"/v1/registrations/{REG}"]
    assert PhonePushStore().get()["devices"] == []


def test_a_password_change_unpairs_every_phone():
    with flags(phone_push=True):
        _pair(X25519PrivateKey.generate())
    AuthStore().set_password_hash("new-hash")
    assert PhonePushStore().get()["devices"] == []
    assert PhonePushStore().get()["server_sk"]


def test_pairing_is_locked_on_the_public_demo():
    assert is_demo_locked("POST", "/api/phone-push/devices")
    assert is_demo_locked("GET", "/api/phone-push")


# ── sending ────────────────────────────────────────────────────────────────────────────────


def test_each_phone_gets_its_own_seal_and_a_new_sequence():
    fake = FakeRelay()
    device, other = X25519PrivateKey.generate(), X25519PrivateKey.generate()
    with flags(phone_push=True):
        server_pk = _pair(device)
        _pair(other, REG2)
        content = envelope.PushContent("alert", "Budget", "Groceries is over by $12.40")
        assert asyncio.run(service.deliver(content)) == {"sent": 2, "dropped": 0, "failed": 0}
        asyncio.run(service.deliver(content))
    mine = [p for p in fake.pushes if p["registration_id"] == REG]
    assert [_open(p["payload"], device, server_pk)["seq"] for p in mine] == [1, 2]
    assert _open(mine[0]["payload"], device, server_pk)["body"] == "Groceries is over by $12.40"
    with pytest.raises(hpke.HpkeOpenError):
        _open(mine[0]["payload"], other, server_pk)


def test_a_phone_the_relay_no_longer_knows_is_dropped():
    FakeRelay(status=404)
    with flags(phone_push=True):
        _pair(X25519PrivateKey.generate())
        result = asyncio.run(service.deliver(envelope.PushContent("alert", "T", "B")))
    assert result == {"sent": 0, "dropped": 1, "failed": 0}
    assert PhonePushStore().get()["devices"] == []


def test_a_relay_error_keeps_the_phone():
    FakeRelay(status=500)
    with flags(phone_push=True):
        _pair(X25519PrivateKey.generate())
        result = asyncio.run(service.deliver(envelope.PushContent("alert", "T", "B")))
    assert result["failed"] == 1 and len(PhonePushStore().get()["devices"]) == 1


def test_the_notify_channel_carries_the_title_and_sends_nothing_when_off():
    fake = FakeRelay()
    device = X25519PrivateKey.generate()
    with flags(phone_push=True):
        server_pk = _pair(device)
        result = asyncio.run(
            notify.notify("ACME is down 6%", channels=["phone_push"], title="Price alert")
        )
    assert result["phone_push"]["sent"] == 1
    message = _open(fake.pushes[0]["payload"], device, server_pk)
    assert (message["title"], message["body"], message["kind"]) == (
        "Price alert",
        "ACME is down 6%",
        "alert",
    )
    with flags(phone_push=False):
        off = asyncio.run(notify.notify("x", channels=["phone_push"]))
    assert off["phone_push"] == {"skipped": "phone_push_off"} and len(fake.pushes) == 1


def test_a_paired_phone_is_a_channel_an_alert_kind_can_pick():
    from backend.services import connectors, notify_routes

    with flags(phone_push=False):
        assert "phone_push" not in connectors.known_channel_ids()
    with flags(phone_push=True):
        before = [c for c in connectors.notifiable_channels() if c["id"] == "phone_push"]
        _pair(X25519PrivateKey.generate())
        after = [c for c in connectors.notifiable_channels() if c["id"] == "phone_push"]
        assert before == [{"id": "phone_push", "label": "iPhone", "available": False}]
        assert after[0]["available"] is True
        assert notify_routes.normalize_channels(["phone_push"]) == ["phone_push"]


def test_a_test_push_needs_a_paired_phone():
    FakeRelay()
    with flags(phone_push=True):
        client = _client()
        assert client.post("/api/phone-push/test").status_code == 409
        _pair(X25519PrivateKey.generate())
        assert client.post("/api/phone-push/test").json()["sent"] == 1


def _client() -> TestClient:
    """The app as Private Cloud's gateway calls it: its token, and a signed-in session."""
    from backend.main import app

    return TestClient(
        app, headers={"X-Onw-Gateway-Token": GATEWAY_TOKEN, "X-Onw-Gateway-Auth": "session"}
    )


# ── what a tap opens, and plain text (flag notify_user) ────────────────────────────────────


def test_the_phone_channel_carries_what_to_open():
    fake = FakeRelay()
    device = X25519PrivateKey.generate()
    target = {"screen": "conversation", "session_id": "s1"}
    with flags(phone_push=True, notify_user=True):
        server_pk = _pair(device)
        asyncio.run(notify.notify("x", channels=["phone_push"], title="Lucius", open=target))
    assert _open(fake.pushes[0]["payload"], device, server_pk)["open"] == target


def test_a_channel_without_an_open_slot_is_called_as_before(monkeypatch):
    from backend.core import channels

    calls: list[tuple] = []

    async def telegram(message):
        calls.append((message,))
        return {"sent": 1}

    monkeypatch.setitem(channels._CHANNELS, "fake_telegram", telegram)
    with flags(notify_user=True):
        result = asyncio.run(
            notify.notify("hello", channels=["fake_telegram"], open={"screen": "intelligence"})
        )
    assert result["fake_telegram"] == {"sent": 1} and calls == [("hello",)]


def test_with_the_flag_off_open_reaches_no_channel(monkeypatch):
    from backend.core import channels

    seen: list = []

    async def phone(message, title=None, open=None):
        seen.append(open)
        return {"sent": 1}

    monkeypatch.setitem(channels._CHANNELS, "fake_phone", phone)
    with flags(notify_user=False):
        asyncio.run(notify.notify("hi", channels=["fake_phone"], open={"screen": "intelligence"}))
    assert seen == [None]


@pytest.mark.parametrize(
    "markdown, text",
    [
        ("**Price alert — ACME**", "Price alert — ACME"),
        (
            "Sources: [Reuters](https://example.com/a) [AP](https://example.com/b)",
            "Sources: Reuters AP",
        ),
        ("## Today\n- one\n* two", "Today\n• one\n• two"),
        ("| Name | Change |\n|---|---|\n| ACME | -5.2% |", "Name — Change\nACME — -5.2%"),
        ("_soft_ and `code`", "soft and code"),
        ("2 * 3 = 6, a_b_c", "2 * 3 = 6, a_b_c"),
    ],
)
def test_markdown_becomes_plain_text(markdown, text):
    from backend.services.phone_push import plain

    assert plain.to_text(markdown) == text


@pytest.mark.parametrize("markdown", ["a \x000\x00 b", "`x` \x007\x00", "\x00\x00"])
def test_a_nul_in_the_text_never_loses_the_push(markdown):
    from backend.services.phone_push import plain

    text = plain.to_text(markdown)
    assert "\x00" not in text


def test_the_body_does_not_repeat_the_title():
    from backend.services.phone_push import plain

    body = plain.for_phone("🔔 **Price alert — ACME**\n\nACME fell 5.2%.", "Price alert — ACME")
    assert body == "ACME fell 5.2%."


def test_the_phone_gets_plain_text_with_the_flag_on():
    fake = FakeRelay()
    device = X25519PrivateKey.generate()
    with flags(phone_push=True, notify_user=True):
        server_pk = _pair(device)
        asyncio.run(
            notify.notify(
                "🔔 **Price alert — ACME**\n\nACME fell. [Reuters](https://example.com/a)",
                channels=["phone_push"],
                title="Price alert — ACME",
            )
        )
    message = _open(fake.pushes[0]["payload"], device, server_pk)
    assert message["body"] == "ACME fell. Reuters"


def test_with_the_flag_off_the_phone_gets_the_message_as_before():
    fake = FakeRelay()
    device = X25519PrivateKey.generate()
    raw = "🔔 **Price alert — ACME**\n\nACME fell. [Reuters](https://example.com/a)"
    with flags(phone_push=True, notify_user=False):
        server_pk = _pair(device)
        asyncio.run(
            notify.notify(
                raw,
                channels=["phone_push"],
                title="Price alert — ACME",
                open={"screen": "intelligence"},
            )
        )
    message = _open(fake.pushes[0]["payload"], device, server_pk)
    assert message["body"] == raw and "open" not in message
