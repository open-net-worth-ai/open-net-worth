"""The one shape every watch rule returns: ``{kind, tone, weight, severity, text}`` (+ optional
``meta`` for the numbers a later rule — materiality, the explained alert — needs)."""

from __future__ import annotations

from typing import Any


def finding(
    kind: str, tone: str, weight: float, severity: str, text: str, msg: dict[str, Any] | None = None
) -> dict:
    """``msg`` is the sentence's ``ui_msg`` twin: the screen translates ``text`` from it."""
    out: dict[str, Any] = {
        "kind": kind,
        "tone": tone,
        "weight": round(weight, 1),
        "severity": severity,
        "text": text,
    }
    if msg:
        out["i18n"] = {"text": msg}
    return out
