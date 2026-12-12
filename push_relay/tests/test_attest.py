import base64

import pytest
from attest_fixtures import APP_ID, Authority, build_attestation, cbor_encode
from cryptography.hazmat.primitives.serialization import Encoding
from onw_relay.attest import AAGUID_PRODUCTION, AttestationError, AttestationVerifier, extract_nonce

CHALLENGE = "challenge-for-tests"


@pytest.fixture(scope="module")
def authority():
    return Authority()


def verifier_for(authority, **kwargs):
    return AttestationVerifier(authority.root_cert, kwargs.pop("app_id", APP_ID), **kwargs)


def verify(authority, key_id, attestation, *, challenge=CHALLENGE, environment="sandbox", **kwargs):
    verifier_for(authority, **kwargs).verify(
        key_id=key_id, attestation=attestation, challenge=challenge, environment=environment
    )


@pytest.mark.parametrize("environment", ["sandbox", "production"])
def test_valid_attestation(authority, environment):
    key_id, att = build_attestation(authority, CHALLENGE, environment=environment)
    verify(authority, key_id, att, environment=environment)


def test_root_loaded_from_pem_file(authority, tmp_path):
    pem = tmp_path / "root.pem"
    pem.write_bytes(authority.root_cert.public_bytes(Encoding.PEM))
    key_id, att = build_attestation(authority, CHALLENGE)
    AttestationVerifier.from_pem_file(pem, APP_ID).verify(
        key_id=key_id, attestation=att, challenge=CHALLENGE, environment="sandbox"
    )


CASES = [
    ("wrong_root", {}, {"other_root": True}, "chain_invalid"),
    ("expired_leaf", {"leaf_expired": True}, {}, "certificate_expired"),
    ("clock_far_future", {}, {"clock": lambda: 4_000_000_000}, "certificate_expired"),
    ("wrong_nonce", {"nonce_override": b"\x00" * 32}, {}, "nonce_mismatch"),
    ("wrong_challenge", {}, {"challenge": "another"}, "nonce_mismatch"),
    ("no_extension", {"omit_extension": True}, {}, "nonce_missing"),
    ("bad_key_id", {"key_id_override": b"\x01" * 32}, {}, "key_id_mismatch"),
    ("wrong_app", {}, {"app_id": "TEAMID1234.other.app"}, "app_id_mismatch"),
    ("sign_count", {"sign_count": 1}, {}, "sign_count_nonzero"),
    ("sandbox_declared_production", {}, {"environment": "production"}, "environment_mismatch"),
    (
        "production_declared_sandbox",
        {"environment": "production"},
        {"environment": "sandbox"},
        "environment_mismatch",
    ),
    ("bad_aaguid", {"aaguid": b"appattestdevelop"[::-1]}, {}, "environment_mismatch"),
    ("credential_id", {"credential_id_override": b"\x02" * 32}, {}, "credential_id_mismatch"),
    ("fmt", {"fmt": "packed"}, {}, "format_unsupported"),
    ("one_certificate", {"x5c_count": 1}, {}, "attestation_malformed"),
    ("short_auth_data", {"truncate_auth_data": 40}, {}, "auth_data_short"),
]


@pytest.mark.parametrize("name,build,check,reason", CASES, ids=[c[0] for c in CASES])
def test_each_check_fails(authority, name, build, check, reason):
    key_id, att = build_attestation(authority, CHALLENGE, **build)
    check = dict(check)
    target = Authority() if check.pop("other_root", False) else authority
    with pytest.raises(AttestationError) as err:
        verify(target, key_id, att, **check)
    assert err.value.reason == reason


def test_intermediate_must_be_a_ca():
    bad = Authority(inter_is_ca=False)
    key_id, att = build_attestation(bad, CHALLENGE)
    with pytest.raises(AttestationError) as err:
        verify(bad, key_id, att)
    assert err.value.reason == "chain_invalid"


def test_malformed_nonce_extension(authority):
    from cryptography import x509
    from onw_relay.attest import NONCE_OID

    bogus = x509.UnrecognizedExtension(NONCE_OID, b"\x30\x03\x04\x01\x00")
    key_id, att = build_attestation(authority, CHALLENGE, extension=bogus)
    with pytest.raises(AttestationError) as err:
        verify(authority, key_id, att)
    assert err.value.reason == "nonce_extension_malformed"


@pytest.mark.parametrize(
    "key_id,att,reason",
    [
        ("!!!", "AAAA", "key_id_invalid"),
        ("AAAA", "!!!", "attestation_invalid"),
        ("AAAA", base64.b64encode(b"\xff\xff").decode(), "attestation_malformed"),
        (
            "AAAA",
            base64.b64encode(cbor_encode({"fmt": "apple-appattest"})).decode(),
            "attestation_malformed",
        ),
        (
            "AAAA",
            base64.b64encode(
                cbor_encode(
                    {"fmt": "apple-appattest", "authData": b"", "attStmt": {"x5c": [b"x", b"y"]}}
                )
            ).decode(),
            "certificate_malformed",
        ),
    ],
)
def test_garbage_is_refused(authority, key_id, att, reason):
    with pytest.raises(AttestationError) as err:
        verify(authority, key_id, att)
    assert err.value.reason == reason


def test_extract_nonce_rejects_trailing_bytes():
    good = b"\x30\x24\xa1\x22\x04\x20" + b"\x07" * 32
    assert extract_nonce(good) == b"\x07" * 32
    with pytest.raises(AttestationError):
        extract_nonce(good + b"\x00")


def test_production_aaguid_has_seven_zero_bytes():
    assert AAGUID_PRODUCTION == b"appattest" + b"\x00" * 7 and len(AAGUID_PRODUCTION) == 16
