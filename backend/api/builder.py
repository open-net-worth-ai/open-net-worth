"""Auth-gated human API for the Open Net Worth Builder workspace."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from backend.api.error_i18n import ui_error
from backend.core.ui_text import ui_msg
from backend.services.builder import (
    ActiveRunError,
    BuilderValidationError,
    EngineUnavailableError,
    RunNotFoundError,
    builder_manager,
)

router = APIRouter()


class BuilderRunBody(BaseModel):
    engine: Literal["codex", "claude"]
    mode: Literal["plan", "build"]
    prompt: str


def _builder_http(status_code: int, exc: Exception) -> HTTPException:
    ui = getattr(exc, "ui", None)
    return ui_error(status_code, str(exc), ui) if ui else HTTPException(status_code, str(exc))


@router.get("/api/builder/status")
def get_builder_status():
    return builder_manager.status()


@router.post("/api/builder/runs")
async def start_builder_run(body: BuilderRunBody):
    try:
        return await builder_manager.start(body.engine, body.mode, body.prompt)
    except BuilderValidationError as exc:
        raise _builder_http(422, exc) from exc
    except (ActiveRunError, EngineUnavailableError) as exc:
        raise _builder_http(409, exc) from exc


@router.get("/api/builder/runs/{run_id}")
def get_builder_run(run_id: str, after: int = Query(default=0, ge=0)):
    try:
        return builder_manager.get(run_id, after=after)
    except RunNotFoundError as exc:
        raise ui_error(
            404, "Builder run not found.", ui_msg("settings.error.builderRunNotFound")
        ) from exc


@router.delete("/api/builder/runs/{run_id}")
async def stop_builder_run(run_id: str):
    try:
        return await builder_manager.cancel(run_id)
    except RunNotFoundError as exc:
        raise ui_error(
            404, "Builder run not found.", ui_msg("settings.error.builderRunNotFound")
        ) from exc
