"""Error responses a screen can show in the interface language.

An error keeps its English ``detail`` (Lucius, MCP and API clients read it). When the error
carries interface text — a domain error raised with ``ui=ui_msg(...)``, or ``ui_error(...)``
here — the response adds ``detail_i18n``: the catalog key and values the SPA's ``authFetch``
translates in place (``frontend/src/api/client.ts``). Routers keep their usual
``raise HTTPException(..., detail=str(exc)) from exc``: the handler finds the domain error
behind it. Docs: ``docs/TRANSLATING.md``.
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.core.errors import OpenNetWorthError


class UiHTTPException(HTTPException):
    """An ``HTTPException`` whose string ``detail`` has an interface-text twin."""

    def __init__(self, status_code: int, detail: str, ui: dict[str, Any], **kwargs: Any) -> None:
        super().__init__(status_code=status_code, detail=detail, **kwargs)
        self.ui = ui


def ui_error(status_code: int, detail: str, ui: dict[str, Any]) -> UiHTTPException:
    """``raise ui_error(404, "Account not found", ui_msg("accounts.error.accountNotFound"))``"""
    return UiHTTPException(status_code, detail, ui)


def _ui_of(exc: BaseException) -> dict[str, Any] | None:
    """The interface text behind an HTTP error: its own, else the domain error it wraps."""
    ui = getattr(exc, "ui", None)
    if isinstance(ui, dict):
        return ui
    seen: set[int] = set()
    cause = exc.__cause__ or exc.__context__
    while cause is not None and id(cause) not in seen:
        seen.add(id(cause))
        if isinstance(cause, OpenNetWorthError) and isinstance(cause.ui, dict):
            # Only when the router passed the domain error's own message on: a router that
            # chose its own wording must not be shown someone else's translation.
            return cause.ui if str(exc.detail) == cause.message else None  # type: ignore[attr-defined]
        cause = cause.__cause__ or cause.__context__
    return None


async def _http_error_with_ui(request: Request, exc: StarletteHTTPException):
    ui = _ui_of(exc) if isinstance(exc.detail, str) else None
    if ui is None:
        return await http_exception_handler(request, exc)
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "detail_i18n": jsonable_encoder(ui)},
        headers=getattr(exc, "headers", None),
    )


def install(app: FastAPI) -> None:
    app.add_exception_handler(StarletteHTTPException, _http_error_with_ui)
