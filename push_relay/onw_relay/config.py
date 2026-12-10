"""Configuration, read from environment variables only."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Mapping


class ConfigError(Exception):
    """A required setting is missing or unusable; the relay refuses to start."""


@dataclass(frozen=True)
class Settings:
    apns_key_path: Path
    apns_key_id: str
    attest_root_path: Path
    team_id: str = "5XC4J7HSAC"
    bundle_id: str = "ai.opennetworth.ios"
    db_path: Path = Path("/data/relay.db")
    registration_rate_per_hour: int = 120
    registration_burst: int = 20
    ip_push_rate_per_hour: int = 600
    ip_push_burst: int = 60
    ip_register_rate_per_hour: int = 60
    ip_register_burst: int = 10
    trusted_proxy_hops: int = 0

    @property
    def app_id(self) -> str:
        """The App Attest relying-party id: team id + bundle id."""
        return f"{self.team_id}.{self.bundle_id}"

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "Settings":
        env = os.environ if env is None else env

        def required(name: str) -> str:
            value = env.get(name, "").strip()
            if not value:
                raise ConfigError(f"{name} is required")
            return value

        def number(name: str, default: int) -> int:
            raw = env.get(name, "").strip()
            if not raw:
                return default
            try:
                value = int(raw)
            except ValueError:
                raise ConfigError(f"{name} must be an integer") from None
            if value < 0:
                raise ConfigError(f"{name} must not be negative")
            return value

        defaults = cls.__dataclass_fields__
        return cls(
            apns_key_path=Path(required("RELAY_APNS_KEY_PATH")),
            apns_key_id=required("RELAY_APNS_KEY_ID"),
            attest_root_path=Path(required("RELAY_ATTEST_ROOT_CA_PATH")),
            team_id=env.get("RELAY_TEAM_ID", "").strip() or defaults["team_id"].default,
            bundle_id=env.get("RELAY_BUNDLE_ID", "").strip() or defaults["bundle_id"].default,
            db_path=Path(env.get("RELAY_DB_PATH", "").strip() or defaults["db_path"].default),
            registration_rate_per_hour=number("RELAY_REGISTRATION_RATE_PER_HOUR", 120),
            registration_burst=number("RELAY_REGISTRATION_BURST", 20),
            ip_push_rate_per_hour=number("RELAY_IP_PUSH_RATE_PER_HOUR", 600),
            ip_push_burst=number("RELAY_IP_PUSH_BURST", 60),
            ip_register_rate_per_hour=number("RELAY_IP_REGISTER_RATE_PER_HOUR", 60),
            ip_register_burst=number("RELAY_IP_REGISTER_BURST", 10),
            trusted_proxy_hops=number("RELAY_TRUSTED_PROXY_HOPS", 0),
        )
