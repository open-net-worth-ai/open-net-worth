"""A stranger's file is parsed in a capped child — and a hang or a crash stays in the child."""

from __future__ import annotations

import fitz
import pytest

from backend.services import email_attachments, isolated_parse
from backend.services.attachment_parse import PasswordProtectedPdfError


def _pdf(text: str, password: str | None = None) -> bytes:
    doc = fitz.open()
    doc.new_page().insert_text((72, 72), text)
    if password:
        return doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw=password, owner_pw=password)
    return doc.tobytes()


def test_child_reads_a_pdf():
    got = isolated_parse.parse_text(
        "ticket.pdf", "application/pdf", _pdf("ACME Air AC123"), max_chars=500
    )
    assert got["kind"] == "text"
    assert "AC123" in got["text"]


def test_child_reads_a_csv():
    got = isolated_parse.parse_text(
        "a.csv", "text/csv", b"date,amount\n2026-01-02,12.50\n", max_chars=500
    )
    assert "12.50" in got["text"]


def test_child_bounds_its_output():
    got = isolated_parse.parse_text("a.txt", "text/plain", b"x" * 5000, max_chars=100)
    assert len(got["text"]) == 101  # one past the cap, so the caller can mark it truncated


def test_password_protected_pdf_raises_the_same_error():
    with pytest.raises(PasswordProtectedPdfError):
        isolated_parse.parse_text("s.pdf", "application/pdf", _pdf("x", "pw"), max_chars=100)


def test_unsupported_type_raises_value_error():
    with pytest.raises(ValueError):
        isolated_parse.parse_text("a.bin", "application/octet-stream", b"\x00\x01", max_chars=100)


def test_a_child_that_runs_out_of_time_is_killed():
    with pytest.raises(isolated_parse.ParseTimeoutError):
        isolated_parse.parse_text("a.txt", "text/plain", b"hi", max_chars=100, timeout=0.001)


def test_a_child_that_dies_is_a_crash_not_an_answer(monkeypatch):
    monkeypatch.setattr(isolated_parse, "_MODULE", "backend.services.no_such_module_here")
    with pytest.raises(isolated_parse.ParseCrashedError):
        isolated_parse.parse_text("a.txt", "text/plain", b"hi", max_chars=100)


def test_garbage_from_the_child_is_a_crash(monkeypatch):
    monkeypatch.setattr(isolated_parse, "_run_child", lambda stdin, timeout: b"not json")
    with pytest.raises(isolated_parse.ParseCrashedError):
        isolated_parse.parse_text("a.txt", "text/plain", b"hi", max_chars=100)


def _part(name="a.pdf"):
    return {"filename": name, "content_type": "application/pdf", "size": 10, "content": b"%PDF"}


def test_a_hung_attachment_gets_a_note_and_the_rest_still_read(monkeypatch):
    def fake(filename, mime, content, *, max_chars, timeout):
        if filename == "hang.pdf":
            raise isolated_parse.ParseTimeoutError("slow")
        return {"kind": "text", "text": "ok"}

    monkeypatch.setattr(email_attachments, "parse_text", fake)
    [[hung, fine]] = email_attachments.read_attachments([[_part("hang.pdf"), _part("b.pdf")]])
    assert "too long" in hung["note"]
    assert fine["text"] == "ok"


def test_a_crashed_parser_gets_a_note(monkeypatch):
    def fake(*a, **k):
        raise isolated_parse.ParseCrashedError("oom")

    monkeypatch.setattr(email_attachments, "parse_text", fake)
    [[entry]] = email_attachments.read_attachments([[_part()]])
    assert "Could not be read" in entry["note"]


def test_the_call_deadline_stops_further_parsing(monkeypatch):
    calls = []

    def fake(filename, mime, content, *, max_chars, timeout):
        calls.append(timeout)
        return {"kind": "text", "text": "ok"}

    monkeypatch.setattr(email_attachments, "parse_text", fake)
    monkeypatch.setattr(email_attachments, "CALL_DEADLINE_SECONDS", 0)
    [[entry]] = email_attachments.read_attachments([[_part()]])
    assert calls == []
    assert "ran out of time" in entry["note"]
