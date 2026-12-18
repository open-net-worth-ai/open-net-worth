"""Where each KIND of Intel notification is sent outside the app (Settings › Notifications).

``config.notify_routes`` maps a kind to the external channel ids it goes to. In-app is never
listed: every kind always lands in the app. A price alert owns its OWN ``channels`` (saved on
the alert); its row here is only the default a NEW alert starts with — nothing reads it at fire
time. ADR 2026-09-30-notification-channels-per-kind-and-per-alert.

Under flag ``notify_user`` one more kind, ``lucius``, says where Lucius himself reaches the owner:
his messages, Automation results, approval notices and capture outcomes. It is stored only once
chosen; until then it means every connected channel except email (email only when it is the one
channel connected).
"""

from __future__ import annotations

import logging

from backend.core.errors import ValidationError

logger = logging.getLogger(__name__)

PRICE_ALERTS = "price_alerts"
WATCH_ALERTS = "watch_alerts"
NEWS = "news"
LUCIUS = "lucius"
NOTIFY_KINDS = (PRICE_ALERTS, WATCH_ALERTS, NEWS, LUCIUS)
# The kinds that default to [] (in-app only); ``lucius`` has no stored default.
_ALERT_KINDS = (PRICE_ALERTS, WATCH_ALERTS, NEWS)


def lucius_enabled() -> bool:
    """Flag ``notify_user``: the one switch every ``lucius`` route path reads. Never raises: an
    unreadable flag counts as off (as in ``catalog.flag_hidden_tools``), so a notice is sent the
    way it was before the flag existed rather than lost to a flag-store error."""
    from backend.services.feature_flags import enabled

    try:
        return enabled("notify_user")
    except Exception:
        logger.warning("notify_user: could not read the flag; treating it as off", exc_info=True)
        return False


def default_routes() -> dict[str, list[str]]:
    return {kind: [] for kind in _ALERT_KINDS}


def routes_from_config(config: dict | None) -> dict[str, list[str]]:
    stored = (config or {}).get("notify_routes") or {}
    if not lucius_enabled():
        return {kind: list(stored.get(kind) or []) for kind in _ALERT_KINDS}
    routes = {kind: list(stored.get(kind) or []) for kind in _ALERT_KINDS}
    if isinstance(stored.get(LUCIUS), list):
        routes[LUCIUS] = list(stored[LUCIUS])
    return routes


def lucius_choice() -> list[str] | None:
    """The owner's stored ``lucius`` channels, or ``None`` if never chosen. Raises if the
    config cannot be read, so a caller can tell "unreadable" from "never chosen"."""
    from backend.services.watchlist import read_watchlist

    stored = (read_watchlist().get("config") or {}).get("notify_routes") or {}
    choice = stored.get(LUCIUS)
    return list(choice) if isinstance(choice, list) else None


def available_channel_ids() -> set[str]:
    """External channel ids that would deliver right now (connected and enabled)."""
    from backend.services.connectors import notifiable_channels

    return {c["id"] for c in notifiable_channels() if c.get("available")}


def lucius_channels() -> list[str]:
    """Where Lucius's own messages go now, outside the app. Never raises: an unreadable
    setting reaches every registered channel, so a notice is never lost to a config error."""
    from backend.core.channels import registered_channels

    registered = [name for name in registered_channels() if name != "in_app"]
    try:
        choice = lucius_choice()
    except Exception:
        return registered
    if choice is not None:
        return [cid for cid in choice if cid != "in_app"]
    try:
        available = available_channel_ids()
    except Exception:
        return registered
    connected = [name for name in registered if name in available]
    if any(name != "email" for name in connected):
        connected = [name for name in connected if name != "email"]
    return connected


def channels_for(kind: str) -> list[str]:
    """The external channels ``kind`` goes to right now. Never raises — a notification path
    must not break on a config read; an unreadable config sends nowhere outside the app."""
    try:
        from backend.services.watchlist import read_watchlist

        return routes_from_config(read_watchlist().get("config"))[kind]
    except Exception:
        return []


def _known_external_ids() -> set[str]:
    from backend.services.connectors import known_channel_ids

    return known_channel_ids() - {"in_app"}


def normalize_channels(channels: object) -> list[str]:
    """A saved channel list: known external ids only, de-duplicated, order kept. An unknown id
    RAISES (never silently dropped) so a caller learns its choice was not stored."""
    if channels is None:
        return []
    if not isinstance(channels, list) or not all(isinstance(c, str) for c in channels):
        raise ValidationError("channels must be a list of channel ids")
    known = _known_external_ids()
    out: list[str] = []
    for raw in channels:
        cid = raw.strip()
        if cid == "in_app" or not cid or cid in out:
            continue
        if cid not in known:
            raise ValidationError(f"unknown channel {cid!r}; known: {sorted(known)}")
        out.append(cid)
    return out


def merge_routes(current: dict | None, patch: object) -> dict[str, list[str]]:
    """Apply a partial ``{kind: [channel ids]}`` patch onto the stored routes."""
    if not isinstance(patch, dict):
        raise ValidationError("notify_routes must be an object of {kind: [channel ids]}")
    if not lucius_enabled():
        merged = routes_from_config({"notify_routes": current or {}})
        for kind, channels in patch.items():
            if kind not in _ALERT_KINDS:
                raise ValidationError(f"unknown notification kind {kind!r}; known: {_ALERT_KINDS}")
            merged[kind] = normalize_channels(channels)
        stored_lucius = (current or {}).get(LUCIUS)
        if isinstance(stored_lucius, list):
            # A choice made while the flag was on is kept, never rewritten.
            merged[LUCIUS] = list(stored_lucius)
        return merged
    merged = routes_from_config({"notify_routes": current or {}})
    for kind, channels in patch.items():
        if kind not in NOTIFY_KINDS:
            raise ValidationError(f"unknown notification kind {kind!r}; known: {NOTIFY_KINDS}")
        merged[kind] = normalize_channels(channels)
    return merged


def lucius_route_summary() -> dict:
    """``{"chosen", "channels"}`` for ``GET /api/alert-channels``: the stored ids once chosen,
    else the connected channels the default reaches now."""
    try:
        choice = lucius_choice()
    except Exception:
        choice = None
    if choice is not None:
        return {"chosen": True, "channels": [cid for cid in choice if cid != "in_app"]}
    return {"chosen": False, "channels": lucius_channels()}
