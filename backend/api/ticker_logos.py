"""Logos: an instrument's, a merchant's, the owner's on/off switch, and keeping the whole set.

Auth-gated like every ``/api`` route; a same-origin ``<img>`` carries the session cookie.
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import Response
from pydantic import BaseModel

from backend.services import logo_host, merchant_logos, ticker_logos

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


class LogoSetPatch(BaseModel):
    keep_all: bool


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


@router.get("/api/merchant-logos")
def merchant_logo_map() -> dict:
    """``{payee_id: slug}`` for every payee whose logo the set has. Sync: may fetch the index."""
    return {"payees": merchant_logos.payee_logos()}


@router.get("/api/merchant-logos/{slug}")
def merchant_logo(slug: str, theme: ticker_logos.Theme = "light") -> Response:
    body = merchant_logos.get_logo(slug, theme)
    if body is None:
        return Response(status_code=404, headers=_NONE_HEADERS)
    return Response(content=body, media_type="image/webp", headers=_IMG_HEADERS)


@router.get("/api/config/logo-set")
def get_logo_set() -> dict:
    return logo_host.pack_status()


@router.put("/api/config/logo-set")
def put_logo_set(body: LogoSetPatch) -> dict:
    """On: download the whole set in the background and ask for nothing one at a time. Off:
    delete it and go back to fetching each logo when first needed."""
    return logo_host.set_keep_all(body.keep_all)


@router.post("/api/config/logo-set/refresh")
def refresh_logo_set() -> dict:
    if logo_host.keep_all():
        logo_host.start_pack_download()
    return logo_host.pack_status()
