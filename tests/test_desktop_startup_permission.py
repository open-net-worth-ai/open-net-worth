"""A book another OS user made fails boot with PermissionError; the log must say so.

The desktop app turns the exact phrase into the recovery screen's explanation, so a report
no longer arrives as a bare "desktop startup configuration failed" (2026-11-29).
"""

import logging

from backend.cli import desktop


def _raise(exc):
    def boom(_stream):
        raise exc

    return boom


def test_permission_error_names_the_unreadable_book(monkeypatch, caplog):
    monkeypatch.setattr(
        desktop,
        "read_bootstrap",
        _raise(PermissionError(13, "Permission denied", "/book/data/onw.db")),
    )
    with caplog.at_level(logging.ERROR, logger=desktop.logger.name):
        assert desktop.main() == 1
    message = caplog.records[-1].getMessage()
    assert "this user cannot open the book folder's files" in message
    assert "Permission denied" in message and "/book/data/onw.db" in message


def test_other_startup_errors_carry_their_cause(monkeypatch, caplog):
    monkeypatch.setattr(
        desktop, "read_bootstrap", _raise(ValueError("desktop root must be absolute"))
    )
    with caplog.at_level(logging.ERROR, logger=desktop.logger.name):
        assert desktop.main() == 1
    assert caplog.records[-1].getMessage() == (
        "desktop startup configuration failed: ValueError: desktop root must be absolute"
    )
