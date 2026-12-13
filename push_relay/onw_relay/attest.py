"""Apple App Attest attestation verification.

Follows "Validating apps that connect to your server": only our own app, on a real device,
may register. The receipt is not evaluated (no fraud-metric use here).
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from cryptography import x509
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from . import cbor

NONCE_OID = x509.ObjectIdentifier("1.2.840.113635.100.8.2")
AAGUID_SANDBOX = b"appattestdevelop"
AAGUID_PRODUCTION = b"appattest" + bytes(7)
_FIXED_AUTH_DATA = 32 + 1 + 4 + 16 + 2


class AttestationError(Exception):
    """The attestation failed a check; `reason` is a short fixed code, never client data."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class AuthData:
    rp_id_hash: bytes
    sign_count: int
    aaguid: bytes
    credential_id: bytes


def parse_auth_data(raw: bytes) -> AuthData:
    if len(raw) < _FIXED_AUTH_DATA:
        raise AttestationError("auth_data_short")
    cred_len = int.from_bytes(raw[53:55], "big")
    if len(raw) < _FIXED_AUTH_DATA + cred_len:
        raise AttestationError("auth_data_short")
    return AuthData(
        rp_id_hash=raw[:32],
        sign_count=int.from_bytes(raw[33:37], "big"),
        aaguid=raw[37:53],
        credential_id=raw[55 : 55 + cred_len],
    )


def _der_read(buf: bytes, pos: int) -> tuple[int, bytes, int]:
    """One DER TLV (short or long definite length) -> (tag, content, next position)."""
    if pos + 2 > len(buf):
        raise AttestationError("nonce_extension_malformed")
    tag, first = buf[pos], buf[pos + 1]
    pos += 2
    if first & 0x80:
        count = first & 0x7F
        if count == 0 or count > 2 or pos + count > len(buf):
            raise AttestationError("nonce_extension_malformed")
        length = int.from_bytes(buf[pos : pos + count], "big")
        pos += count
    else:
        length = first
    if pos + length > len(buf):
        raise AttestationError("nonce_extension_malformed")
    return tag, buf[pos : pos + length], pos + length


def extract_nonce(extension_value: bytes) -> bytes:
    """SEQUENCE { [1] { OCTET STRING nonce } } -> nonce."""
    content = extension_value
    for wanted in (0x30, 0xA1, 0x04):
        tag, inner, end = _der_read(content, 0)
        if tag != wanted or end != len(content):
            raise AttestationError("nonce_extension_malformed")
        content = inner
    return content


def _b64decode(value: str, reason: str) -> bytes:
    try:
        return base64.b64decode(value, validate=True)
    except (binascii.Error, ValueError):
        raise AttestationError(reason) from None


class AttestationVerifier:
    def __init__(
        self, root: x509.Certificate, app_id: str, clock: Callable[[], float] = time.time
    ) -> None:
        self._root = root
        self._rp_id_hash = hashlib.sha256(app_id.encode("utf-8")).digest()
        self._clock = clock

    @classmethod
    def from_pem_file(cls, path: Path, app_id: str) -> "AttestationVerifier":
        return cls(x509.load_pem_x509_certificate(path.read_bytes()), app_id)

    def verify(self, *, key_id: str, attestation: str, challenge: str, environment: str) -> None:
        """Raises AttestationError on the first failed check."""
        key_raw = _b64decode(key_id, "key_id_invalid")
        statement = self._decode_object(_b64decode(attestation, "attestation_invalid"))
        auth_raw = statement["authData"]
        x5c = statement["attStmt"]["x5c"]
        leaf = self._verify_chain(x5c)
        client_hash = hashlib.sha256(challenge.encode("utf-8")).digest()
        nonce = hashlib.sha256(auth_raw + client_hash).digest()
        try:
            ext = leaf.extensions.get_extension_for_oid(NONCE_OID).value.value
        except x509.ExtensionNotFound:
            raise AttestationError("nonce_missing") from None
        if not hmac.compare_digest(extract_nonce(ext), nonce):
            raise AttestationError("nonce_mismatch")
        point = leaf.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
        if not hmac.compare_digest(hashlib.sha256(point).digest(), key_raw):
            raise AttestationError("key_id_mismatch")
        self._check_auth_data(parse_auth_data(auth_raw), key_raw, environment)

    def _check_auth_data(self, auth: AuthData, key_raw: bytes, environment: str) -> None:
        if not hmac.compare_digest(auth.rp_id_hash, self._rp_id_hash):
            raise AttestationError("app_id_mismatch")
        if auth.sign_count != 0:
            raise AttestationError("sign_count_nonzero")
        wanted = AAGUID_SANDBOX if environment == "sandbox" else AAGUID_PRODUCTION
        if not hmac.compare_digest(auth.aaguid, wanted):
            raise AttestationError("environment_mismatch")
        if not hmac.compare_digest(auth.credential_id, key_raw):
            raise AttestationError("credential_id_mismatch")

    @staticmethod
    def _decode_object(raw: bytes) -> dict:
        try:
            obj = cbor.loads(raw)
            if obj["fmt"] != "apple-appattest":
                raise AttestationError("format_unsupported")
            x5c, auth = obj["attStmt"]["x5c"], obj["authData"]
        except (cbor.CborError, KeyError, TypeError):
            raise AttestationError("attestation_malformed") from None
        if (
            not isinstance(auth, bytes)
            or not isinstance(x5c, list)
            or len(x5c) != 2
            or not all(isinstance(c, bytes) for c in x5c)
        ):
            raise AttestationError("attestation_malformed")
        return obj

    def _verify_chain(self, x5c: list[bytes]) -> x509.Certificate:
        try:
            leaf, intermediate = (x509.load_der_x509_certificate(c) for c in x5c)
        except ValueError:
            raise AttestationError("certificate_malformed") from None
        now = datetime.fromtimestamp(self._clock(), tz=timezone.utc)
        for cert in (leaf, intermediate, self._root):
            if not cert.not_valid_before_utc <= now <= cert.not_valid_after_utc:
                raise AttestationError("certificate_expired")
        try:
            constraints = intermediate.extensions.get_extension_for_class(
                x509.BasicConstraints
            ).value
            if not constraints.ca:
                raise AttestationError("chain_invalid")
            leaf.verify_directly_issued_by(intermediate)
            intermediate.verify_directly_issued_by(self._root)
        except (x509.ExtensionNotFound, ValueError, TypeError, InvalidSignature):
            raise AttestationError("chain_invalid") from None
        if not isinstance(leaf.public_key(), ec.EllipticCurvePublicKey):
            raise AttestationError("chain_invalid")
        return leaf
