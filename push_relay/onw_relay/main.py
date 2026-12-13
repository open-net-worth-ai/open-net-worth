"""Process entry point: `uvicorn onw_relay.main:create_app_from_env --factory --no-access-log`."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI

from .apns import ApnsJwtProvider, HttpxApnsSender
from .app import create_app
from .attest import AttestationVerifier
from .config import ConfigError, Settings
from .store import Store

log = logging.getLogger("onw_relay")


def create_app_from_env() -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    settings = Settings.from_env()
    for label, path in (
        ("APNs key", settings.apns_key_path),
        ("App Attest root CA", settings.attest_root_path),
    ):
        if not path.is_file():
            raise ConfigError(f"{label} not found at {path}")
    try:
        verifier = AttestationVerifier.from_pem_file(settings.attest_root_path, settings.app_id)
        jwt = ApnsJwtProvider.from_p8(
            settings.apns_key_path, settings.apns_key_id, settings.team_id
        )
    except ValueError as exc:
        raise ConfigError(f"unreadable key material: {exc}") from None
    sender = HttpxApnsSender(jwt, topic=settings.bundle_id)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await sender.aclose()

    app = create_app(settings, verifier, sender, Store(settings.db_path), lifespan=lifespan)
    log.info("relay ready for %s", settings.app_id)
    return app
