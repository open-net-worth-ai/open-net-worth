"""Ticker logos: the image of one instrument, and the owner's on/off switch.

Auth-gated like every ``/api`` route; a same-origin ``<img>`` carries the session cookie.
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import Response
from pydantic import BaseModel

from backend.services import ticker_logos

router = APIRouter()

# A logo barely changes, so the browser and the phone keep each one for a month.
_IMG_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cache-Control": "private, max-age=2592000",
}

# Short, so a logo added to the host or a host that was down shows soon.
_NONE_HEADERS = {"Cache-Control": "private, max-age=600"}


class CompanyLogosPatch(BaseModel):
    enabled: bool


@router.get("/api/instruments/{instrument_id}/logo")
def instrument_logo(instrument_id: str, theme: ticker_logos.Theme = "light") -> Response:
    """The logo as WebP, or 404 when there is none. Sync, so a first fetch runs in a thread."""
    body = ticker_logos.get_logo(instrument_id, theme)
    if body is None:
        return Response(status_code=404, headers=_NONE_HEADERS)
    return Response(content=body, media_type="image/webp", headers=_IMG_HEADERS)


@router.get("/api/config/company-logos")
def get_company_logos() -> dict:
    return {"enabled": ticker_logos.enabled()}


@router.put("/api/config/company-logos")
def put_company_logos(body: CompanyLogosPatch) -> dict:
    return {"enabled": ticker_logos.set_enabled(body.enabled)}
