"""A synthetic App Attest world: our own root CA, an intermediate, a leaf and a hand-built
attestation object. Nothing here is Apple's."""

from __future__ import annotations

import base64
import hashlib
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from cryptography.x509.oid import NameOID
from onw_relay.attest import AAGUID_PRODUCTION, AAGUID_SANDBOX, NONCE_OID

APP_ID = "TEAMID1234.example.app"


def cbor_encode(value) -> bytes:
    def head(major: int, n: int) -> bytes:
        if n < 24:
            return bytes([major << 5 | n])
        for info, size in ((24, 1), (25, 2), (26, 4), (27, 8)):
            if n < 1 << (8 * size):
                return bytes([major << 5 | info]) + n.to_bytes(size, "big")
        raise ValueError(n)

    if isinstance(value, bool):
        return bytes([0xF5 if value else 0xF4])
    if value is None:
        return b"\xf6"
    if isinstance(value, int):
        return head(0, value) if value >= 0 else head(1, -1 - value)
    if isinstance(value, bytes):
        return head(2, len(value)) + value
    if isinstance(value, str):
        raw = value.encode()
        return head(3, len(raw)) + raw
    if isinstance(value, list):
        return head(4, len(value)) + b"".join(cbor_encode(v) for v in value)
    if isinstance(value, dict):
        return head(5, len(value)) + b"".join(
            cbor_encode(k) + cbor_encode(v) for k, v in value.items()
        )
    raise TypeError(type(value))


def _name(cn: str) -> x509.Name:
    return x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, cn)])


def _cert(
    subject: str,
    issuer: str,
    public_key,
    signer,
    *,
    ca: bool,
    not_before: datetime,
    not_after: datetime,
    extra: x509.UnrecognizedExtension | None = None,
):
    builder = (
        x509.CertificateBuilder()
        .subject_name(_name(subject))
        .issuer_name(_name(issuer))
        .public_key(public_key)
        .serial_number(x509.random_serial_number())
        .not_valid_before(not_before)
        .not_valid_after(not_after)
        .add_extension(x509.BasicConstraints(ca=ca, path_length=None), critical=True)
    )
    if extra is not None:
        builder = builder.add_extension(extra, critical=False)
    return builder.sign(signer, hashes.SHA256())


@dataclass
class Authority:
    """Root + intermediate. `root_cert` is what the verifier under test trusts."""

    root_key: ec.EllipticCurvePrivateKey = field(
        default_factory=lambda: ec.generate_private_key(ec.SECP256R1())
    )
    inter_key: ec.EllipticCurvePrivateKey = field(
        default_factory=lambda: ec.generate_private_key(ec.SECP256R1())
    )
    inter_is_ca: bool = True

    def __post_init__(self) -> None:
        now = datetime.now(timezone.utc)
        self.root_cert = _cert(
            "Test Root",
            "Test Root",
            self.root_key.public_key(),
            self.root_key,
            ca=True,
            not_before=now - timedelta(days=1),
            not_after=now + timedelta(days=365),
        )
        self.inter_cert = _cert(
            "Test CA",
            "Test Root",
            self.inter_key.public_key(),
            self.root_key,
            ca=self.inter_is_ca,
            not_before=now - timedelta(days=1),
            not_after=now + timedelta(days=365),
        )


def _nonce_extension(nonce: bytes) -> x509.UnrecognizedExtension:
    octet = b"\x04" + bytes([len(nonce)]) + nonce
    tagged = b"\xa1" + bytes([len(octet)]) + octet
    return x509.UnrecognizedExtension(NONCE_OID, b"\x30" + bytes([len(tagged)]) + tagged)


def build_attestation(
    authority: Authority,
    challenge: str,
    *,
    environment: str = "sandbox",
    app_id: str = APP_ID,
    sign_count: int = 0,
    aaguid: bytes | None = None,
    key_id_override: bytes | None = None,
    credential_id_override: bytes | None = None,
    nonce_override: bytes | None = None,
    extension: x509.UnrecognizedExtension | None = None,
    omit_extension: bool = False,
    fmt: str = "apple-appattest",
    leaf_expired: bool = False,
    x5c_count: int = 2,
    truncate_auth_data: int | None = None,
) -> tuple[str, str]:
    """Returns (key_id_b64, attestation_b64) the way the phone sends them."""
    leaf_key = ec.generate_private_key(ec.SECP256R1())
    point = leaf_key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    key_id = key_id_override or hashlib.sha256(point).digest()
    credential_id = credential_id_override or hashlib.sha256(point).digest()
    aaguid = aaguid or (AAGUID_SANDBOX if environment == "sandbox" else AAGUID_PRODUCTION)
    cose_key = cbor_encode({1: 2, 3: -7, -1: 1, -2: os.urandom(32), -3: os.urandom(32)})
    auth_data = (
        hashlib.sha256(app_id.encode()).digest()
        + b"\x40"
        + sign_count.to_bytes(4, "big")
        + aaguid
        + len(credential_id).to_bytes(2, "big")
        + credential_id
        + cose_key
    )
    if truncate_auth_data is not None:
        auth_data = auth_data[:truncate_auth_data]
    nonce = (
        nonce_override
        or hashlib.sha256(auth_data + hashlib.sha256(challenge.encode()).digest()).digest()
    )
    ext = None if omit_extension else (extension or _nonce_extension(nonce))
    now = datetime.now(timezone.utc)
    leaf = _cert(
        "Test Leaf",
        "Test CA",
        leaf_key.public_key(),
        authority.inter_key,
        ca=False,
        not_before=now - timedelta(days=2),
        not_after=now - timedelta(days=1) if leaf_expired else now + timedelta(days=3),
        extra=ext,
    )
    chain = [leaf.public_bytes(Encoding.DER), authority.inter_cert.public_bytes(Encoding.DER)][
        :x5c_count
    ]
    obj = {"fmt": fmt, "attStmt": {"x5c": chain, "receipt": os.urandom(16)}, "authData": auth_data}
    return base64.b64encode(key_id).decode(), base64.b64encode(cbor_encode(obj)).decode()


def now() -> float:
    return time.time()
