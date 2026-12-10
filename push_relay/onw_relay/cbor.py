"""A minimal CBOR (RFC 8949) decoder: just what an App Attest attestation object uses.

Definite lengths only; integers, byte/text strings, arrays, maps and the simple values
false/true/null. Anything else is refused rather than guessed at.
"""

from __future__ import annotations

from typing import Any

MAX_DEPTH = 16


class CborError(ValueError):
    """The bytes are not CBOR this decoder accepts."""


def loads(data: bytes) -> Any:
    value, end = _decode(data, 0, 0)
    if end != len(data):
        raise CborError("trailing bytes")
    return value


def _read_argument(data: bytes, pos: int, info: int) -> tuple[int, int]:
    if info < 24:
        return info, pos
    if info > 27:
        raise CborError("indefinite or reserved length")
    size = 1 << (info - 24)
    if pos + size > len(data):
        raise CborError("truncated")
    return int.from_bytes(data[pos : pos + size], "big"), pos + size


def _decode(data: bytes, pos: int, depth: int) -> tuple[Any, int]:
    if depth > MAX_DEPTH:
        raise CborError("nested too deeply")
    if pos >= len(data):
        raise CborError("truncated")
    major, info = data[pos] >> 5, data[pos] & 0x1F
    pos += 1
    if major == 7:
        return _simple(info), pos
    if major == 6:
        raise CborError("tags are not supported")
    argument, pos = _read_argument(data, pos, info)
    remaining = len(data) - pos
    if major == 0:
        return argument, pos
    if major == 1:
        return -1 - argument, pos
    if major in (2, 3):
        if argument > remaining:
            raise CborError("truncated")
        raw = data[pos : pos + argument]
        if major == 2:
            return bytes(raw), pos + argument
        try:
            return raw.decode("utf-8"), pos + argument
        except UnicodeDecodeError:
            raise CborError("invalid text string") from None
    if major == 4:
        if argument > remaining:
            raise CborError("truncated")
        items = []
        for _ in range(argument):
            item, pos = _decode(data, pos, depth + 1)
            items.append(item)
        return items, pos
    if argument * 2 > remaining:
        raise CborError("truncated")
    result: dict[Any, Any] = {}
    for _ in range(argument):
        key, pos = _decode(data, pos, depth + 1)
        if isinstance(key, (list, dict)) or key in result:
            raise CborError("unusable map key")
        result[key], pos = _decode(data, pos, depth + 1)
    return result, pos


def _simple(info: int) -> bool | None:
    if info == 20:
        return False
    if info == 21:
        return True
    if info == 22:
        return None
    raise CborError("unsupported simple value")
