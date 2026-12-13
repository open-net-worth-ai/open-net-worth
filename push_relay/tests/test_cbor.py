import pytest
from attest_fixtures import cbor_encode
from onw_relay import cbor


@pytest.mark.parametrize(
    "value",
    [
        0,
        23,
        24,
        255,
        256,
        65535,
        65536,
        2**32,
        2**63,
        -1,
        -24,
        -25,
        -1000,
        b"",
        b"\x00\x01",
        b"x" * 300,
        "",
        "héllo",
        [],
        [1, [2, [3]]],
        {},
        {"a": 1, 2: b"z", "n": {"m": [True, False, None]}},
    ],
)
def test_round_trip(value):
    assert cbor.loads(cbor_encode(value)) == value


@pytest.mark.parametrize(
    "raw",
    [
        b"",
        b"\x18",
        b"\x42\x01",
        b"\x62\xff\xfe",
        b"\x82\x01",
        b"\xa1\x01",
        b"\x5f\x41a\xff",
        b"\x9f\x01\xff",
        b"\xc1\x01",
        b"\xf9\x3c\x00",
        b"\xf7",
        b"\x01\x02",
        b"\xa2\x01\x01\x01\x02",
        b"\xa1\x80\x01",
        b"\x9b\xff\xff\xff\xff\xff\xff\xff\xff",
        b"\x81" * 40 + b"\x00",
    ],
)
def test_rejects(raw):
    with pytest.raises(cbor.CborError):
        cbor.loads(raw)
