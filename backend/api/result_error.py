"""HTTP errors from a choke's ``{"error": ...}`` result.

The apply chokes (lots, positions, options) report a refusal as a dict so an AI tool can read
it. When the refusal is one a person can hit from a screen, the dict also carries
``error_ui`` — a ``ui_msg`` — and the response gains ``detail_i18n`` (``api/error_i18n.py``).
"""

from __future__ import annotations

from fastapi import HTTPException

from backend.api.error_i18n import ui_error


def result_error(status_code: int, result: dict) -> HTTPException:
    """``raise result_error(422, result)`` for a result whose ``error`` is set."""
    ui = result.get("error_ui")
    if isinstance(ui, dict):
        return ui_error(status_code, result["error"], ui)
    return HTTPException(status_code, result["error"])
