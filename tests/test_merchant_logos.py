"""Merchant logos (services/merchant_logos.py) and keeping the whole logo set on this server
(services/logo_host.py). The logo host is stubbed; payee names are synthetic (ACME)."""

from __future__ import annotations

import hashlib
import io
import json
import zipfile

import pytest
from fastapi.testclient import TestClient

from backend.db.payee_store import PayeeStore
from backend.main import app
from backend.services import logo_host, merchant_logos

_WEBP = b"RIFF\x10\x00\x00\x00WEBPVP8 " + b"\x00" * 16
_INDEX = {
    "merchants": {
        "acme": ["ACME", "Acme Coffee"],
        "circle": ["Circle"],
        "trip": ["Trip.com"],
        "x": ["X"],
        "twin": ["Shared"],
        "twin2": ["Shared"],
    }
}


def _pack(files: dict[str, bytes]) -> tuple[bytes, dict]:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, body in files.items():
            z.writestr(name, body)
    body = buf.getvalue()
    return body, {
        "sha256": hashlib.sha256(body).hexdigest(),
        "bytes": len(body),
        "files": len(files),
    }


@pytest.fixture
def host(tmp_path, monkeypatch):
    """``host.files`` maps a path under /v2/ to its body; anything else is a 404."""

    class Host:
        files: dict[str, bytes] = {}
        urls: list[str] = []

        def open(self, url, **_):
            self.urls.append(url)
            rel = url.split("/v2/", 1)[1]
            if rel not in self.files:
                import urllib.error

                raise urllib.error.HTTPError(url, 404, "x", {}, None)
            return io.BytesIO(self.files[rel])

    stub = Host()
    stub.files = {"merchants.json": json.dumps(_INDEX).encode(), "light/merchants/acme.webp": _WEBP}
    stub.urls = []
    monkeypatch.setattr(logo_host, "_DIR", tmp_path / "logos")
    monkeypatch.setattr(logo_host, "_PACK_ROOT", tmp_path / "pack")
    monkeypatch.setattr(logo_host, "_PACK_DIR", tmp_path / "pack" / "v2")
    monkeypatch.setattr(logo_host, "_retry_after", 0.0)
    monkeypatch.setattr(logo_host, "pinned_urlopen", stub.open)
    monkeypatch.setattr(logo_host, "_pack_state", {"state": "idle", "error": None})
    return stub


@pytest.mark.parametrize(
    ("name", "slug"),
    [
        ("ACME", "acme"),
        ("Acme Coffee", "acme"),
        ("SQ *ACME 0423", "acme"),
        ("ACME Pte Ltd Singapore", "acme"),
        ("Trip.com", "trip"),
        ("Circle K", None),
        ("ACME Fan Club", None),
        ("Mr X", None),
        ("X", None),
        ("Shared", None),
        ("", None),
    ],
)
def test_a_payee_matches_a_brand_only_by_its_whole_name(name, slug):
    assert merchant_logos.match(name, merchant_logos._brand_names(_INDEX)) == slug


def test_payees_get_their_brand_and_the_logo_is_fetched_once(host):
    acme = PayeeStore().create("ACME Pte Ltd")
    PayeeStore().create("Circle K")
    client = TestClient(app)
    assert client.get("/api/merchant-logos").json() == {"payees": {acme["id"]: "acme"}}
    for _ in range(2):
        r = client.get("/api/merchant-logos/acme")
        assert r.status_code == 200 and r.content == _WEBP
    assert client.get("/api/merchant-logos/acme", params={"theme": "dark"}).status_code == 404
    assert host.urls.count("https://logos.opennetworth.ai/v2/light/merchants/acme.webp") == 1
    assert host.urls.count("https://logos.opennetworth.ai/v2/merchants.json") == 1


def test_a_slug_the_index_does_not_list_is_never_asked_for(host):
    client = TestClient(app)
    for slug in ("nope", "..", "ACME"):
        assert client.get(f"/api/merchant-logos/{slug}").status_code == 404
    assert all(u.endswith("merchants.json") for u in host.urls)


def test_logos_off_means_no_matching_and_no_request(host):
    PayeeStore().create("ACME")
    logo_host.set_enabled(False)
    client = TestClient(app)
    assert client.get("/api/merchant-logos").json() == {"payees": {}}
    assert client.get("/api/merchant-logos/acme").status_code == 404
    assert host.urls == []


def test_keeping_the_whole_set_serves_from_it_and_asks_for_nothing_else(host, monkeypatch):
    body, info = _pack(
        {
            "merchants.json": json.dumps(_INDEX).encode(),
            "dark/merchants/acme.webp": _WEBP,
            "../escape.webp": _WEBP,
            "dark/stocks/ACME.webp": _WEBP,
        }
    )
    host.files.update({"pack.json": json.dumps(info).encode(), "pack.zip": body})
    monkeypatch.setattr(logo_host, "start_pack_download", logo_host._download_pack)
    client = TestClient(app)
    status = client.put("/api/config/logo-set", json={"keep_all": True}).json()
    assert status["keep_all"] is True and status["state"] == "ready" and status["files"] == 4
    assert not (logo_host._PACK_ROOT / "escape.webp").exists()
    host.urls.clear()
    PayeeStore().create("ACME")
    assert list(client.get("/api/merchant-logos").json()["payees"].values()) == ["acme"]
    assert client.get("/api/merchant-logos/acme", params={"theme": "dark"}).content == _WEBP
    assert client.get("/api/merchant-logos/acme").status_code == 404
    assert host.urls == []


def test_a_set_that_fails_its_checksum_is_not_installed(host, monkeypatch):
    body, info = _pack({"merchants.json": json.dumps(_INDEX).encode()})
    host.files.update(
        {"pack.json": json.dumps({**info, "sha256": "0" * 64}).encode(), "pack.zip": body}
    )
    monkeypatch.setattr(logo_host, "start_pack_download", logo_host._download_pack)
    status = logo_host.set_keep_all(True)
    assert status["state"] == "failed" and "checksum" in status["error"]
    assert logo_host.get_index() == {}
    assert not logo_host._PACK_DIR.exists()


def test_turning_keep_all_off_deletes_the_set_and_fetches_one_at_a_time_again(host, monkeypatch):
    body, info = _pack({"merchants.json": json.dumps(_INDEX).encode()})
    host.files.update({"pack.json": json.dumps(info).encode(), "pack.zip": body})
    monkeypatch.setattr(logo_host, "start_pack_download", logo_host._download_pack)
    logo_host.set_keep_all(True)
    assert logo_host._PACK_DIR.exists()
    status = logo_host.set_keep_all(False)
    assert status == {**status, "keep_all": False, "state": "idle", "files": None}
    assert not logo_host._PACK_ROOT.exists()
    assert merchant_logos.get_logo("acme") == _WEBP
