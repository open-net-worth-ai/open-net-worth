"""A desktop book keeps one address across restarts (2026-12-01).

The desktop app remembers the port a book got and passes it back; the backend binds it when
free and quietly moves to another when not, so a start never fails over a taken port.
"""

import io
import json
import socket

import pytest

from backend.cli.desktop import STABLE_PORTS, bind_book_port, read_bootstrap

_BOOT = {"token": "a" * 40, "instance_id": "book12345", "root": "/book"}


def _free_stable_port() -> int:
    with socket.socket() as probe:
        for port in STABLE_PORTS:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
            return port
    raise AssertionError("no free stable port")


def test_a_free_remembered_port_is_kept():
    port = _free_stable_port()
    with socket.socket() as sock:
        bind_book_port(sock, port)
        assert sock.getsockname()[1] == port


def test_a_taken_remembered_port_moves_to_a_fresh_stable_one():
    with socket.socket() as holder:
        holder.bind(("127.0.0.1", 0))
        holder.listen()
        taken = holder.getsockname()[1]
        with socket.socket() as sock:
            bind_book_port(sock, taken)
            assert sock.getsockname()[1] != taken
            assert sock.getsockname()[1] in STABLE_PORTS


def test_a_new_book_gets_a_stable_port():
    with socket.socket() as sock:
        bind_book_port(sock, None)
        assert sock.getsockname()[1] in STABLE_PORTS


def test_bootstrap_accepts_a_port():
    config = read_bootstrap(io.StringIO(json.dumps({**_BOOT, "port": 24567}) + "\n"))
    assert config["port"] == 24567


@pytest.mark.parametrize("port", [0, 80, 1023, 65536, "24567", 24567.0, True, None])
def test_bootstrap_refuses_a_bad_port(port):
    payload = {**_BOOT, "port": port}
    if port is None:
        # An explicit null is the same as no remembered port.
        assert read_bootstrap(io.StringIO(json.dumps(payload) + "\n"))["port"] is None
        return
    with pytest.raises(ValueError, match="desktop"):
        read_bootstrap(io.StringIO(json.dumps(payload) + "\n"))
