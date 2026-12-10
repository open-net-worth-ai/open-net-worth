"""HPKE (RFC 9180) Auth mode, single shot: DHKEM(X25519, HKDF-SHA256), HKDF-SHA256,
ChaCha20-Poly1305 — the suite the iPhone opens with CryptoKit
(``HPKE.Ciphersuite.Curve25519_SHA256_ChachaPoly``, ``authenticatedBy:``).

``cryptography`` ships HPKE's Base mode only; Auth mode is what proves to the phone that its OWN
server sealed a push, so a relay holding the ciphertext cannot forge one. Built from the RFC's
primitives here and checked against a payload the iPhone's tests open.
"""

from __future__ import annotations

import hashlib
import hmac

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

MODE_AUTH = 0x02
_KEM_ID, _KDF_ID, _AEAD_ID = 0x0020, 0x0001, 0x0003
_KEM_SUITE = b"KEM" + _KEM_ID.to_bytes(2, "big")
_HPKE_SUITE = b"HPKE" + b"".join(i.to_bytes(2, "big") for i in (_KEM_ID, _KDF_ID, _AEAD_ID))
ENC_LENGTH = 32
_NK, _NN, _NH = 32, 12, 32


class HpkeOpenError(Exception):
    """The ciphertext does not open with these keys and this info."""


def raw_public(key: X25519PublicKey) -> bytes:
    return key.public_bytes(Encoding.Raw, PublicFormat.Raw)


def _extract(salt: bytes, ikm: bytes) -> bytes:
    return hmac.new(salt or b"\x00" * _NH, ikm, hashlib.sha256).digest()


def _expand(prk: bytes, info: bytes, length: int) -> bytes:
    out, block, counter = b"", b"", 1
    while len(out) < length:
        block = hmac.new(prk, block + info + bytes([counter]), hashlib.sha256).digest()
        out += block
        counter += 1
    return out[:length]


def _labeled_extract(suite: bytes, salt: bytes, label: bytes, ikm: bytes) -> bytes:
    return _extract(salt, b"HPKE-v1" + suite + label + ikm)


def _labeled_expand(suite: bytes, prk: bytes, label: bytes, info: bytes, length: int) -> bytes:
    return _expand(prk, length.to_bytes(2, "big") + b"HPKE-v1" + suite + label + info, length)


def _shared_secret(dh: bytes, kem_context: bytes) -> bytes:
    prk = _labeled_extract(_KEM_SUITE, b"", b"eae_prk", dh)
    return _labeled_expand(_KEM_SUITE, prk, b"shared_secret", kem_context, 32)


def _key_and_nonce(shared_secret: bytes, info: bytes) -> tuple[bytes, bytes]:
    psk_id_hash = _labeled_extract(_HPKE_SUITE, b"", b"psk_id_hash", b"")
    info_hash = _labeled_extract(_HPKE_SUITE, b"", b"info_hash", info)
    context = bytes([MODE_AUTH]) + psk_id_hash + info_hash
    secret = _labeled_extract(_HPKE_SUITE, shared_secret, b"secret", b"")
    key = _labeled_expand(_HPKE_SUITE, secret, b"key", context, _NK)
    nonce = _labeled_expand(_HPKE_SUITE, secret, b"base_nonce", context, _NN)
    return key, nonce  # sequence 0: the base nonce itself


def seal_auth(
    recipient: X25519PublicKey,
    sender: X25519PrivateKey,
    info: bytes,
    plaintext: bytes,
    aad: bytes = b"",
    ephemeral: X25519PrivateKey | None = None,
) -> bytes:
    """``enc || ciphertext``. ``ephemeral`` is for tests only; a real seal makes a fresh one."""
    eph = ephemeral or X25519PrivateKey.generate()
    enc = raw_public(eph.public_key())
    dh = eph.exchange(recipient) + sender.exchange(recipient)
    kem_context = enc + raw_public(recipient) + raw_public(sender.public_key())
    key, nonce = _key_and_nonce(_shared_secret(dh, kem_context), info)
    return enc + ChaCha20Poly1305(key).encrypt(nonce, plaintext, aad)


def open_auth(
    sealed: bytes,
    recipient: X25519PrivateKey,
    sender: X25519PublicKey,
    info: bytes,
    aad: bytes = b"",
) -> bytes:
    """The other half of ``seal_auth`` — what the phone does; kept here to test the seal."""
    if len(sealed) <= ENC_LENGTH + 16:
        raise HpkeOpenError("too short")
    enc, ct = sealed[:ENC_LENGTH], sealed[ENC_LENGTH:]
    ephemeral = X25519PublicKey.from_public_bytes(enc)
    dh = recipient.exchange(ephemeral) + recipient.exchange(sender)
    kem_context = enc + raw_public(recipient.public_key()) + raw_public(sender)
    key, nonce = _key_and_nonce(_shared_secret(dh, kem_context), info)
    try:
        return ChaCha20Poly1305(key).decrypt(nonce, ct, aad)
    except Exception as exc:  # InvalidTag — a wrong key, sender or info
        raise HpkeOpenError("does not open") from exc
