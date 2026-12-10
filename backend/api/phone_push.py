"""Pairing the iPhone app for push (``Sources/OnwKit/Push/PhonePush.swift`` in the iOS repo):
the status the phone's Settings › Notifications shows, a phone's pairing, its removal and a test.
Thin: each route is one ``services.phone_push.service`` call.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from backend.core.errors import OpenNetWorthError, to_http_status
from backend.services.phone_push import service

router = APIRouter()


class PairRequest(BaseModel):
    registration_id: str = Field(max_length=64)
    device_pk: str = Field(max_length=64)
    send_token: str = Field(max_length=64)
    name: str = Field(default="", max_length=200)


def _raise_http(exc: OpenNetWorthError) -> None:
    raise HTTPException(to_http_status(exc), exc.message or str(exc)) from exc


@router.get("/api/phone-push")
def phone_push_status():
    return service.status()


@router.post("/api/phone-push/devices")
def pair_phone(body: PairRequest):
    try:
        return service.pair(body.registration_id, body.device_pk, body.send_token, body.name)
    except OpenNetWorthError as exc:
        _raise_http(exc)


@router.delete("/api/phone-push/devices/{registration_id}", status_code=204)
async def unpair_phone(registration_id: str):
    try:
        await service.unpair(registration_id)
    except OpenNetWorthError as exc:
        _raise_http(exc)
    return Response(status_code=204)


@router.post("/api/phone-push/test")
async def send_test_push():
    try:
        return await service.send_test()
    except OpenNetWorthError as exc:
        _raise_http(exc)
