"""Two devices opening one setup link at once: exactly one is bound."""

from __future__ import annotations

import threading

from backend.services.shortcuts import tickets


def test_concurrent_first_views_bind_exactly_one_device():
    tickets.revoke_all()
    token = tickets.mint("https://phone.example", "api-token")
    results: list = []
    start = threading.Barrier(16)

    def view(i: int) -> None:
        start.wait()
        results.append(tickets.claim(token, f"device-{i}"))

    threads = [threading.Thread(target=view, args=(i,)) for i in range(16)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert len([r for r in results if r is not None]) == 1
    tickets.revoke_all()
