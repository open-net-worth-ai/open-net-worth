"""alerts_service — the single choke point for standalone price alerts (ADR 0014).

Import-pure (services → db → core). All alert mutations flow through
``apply_alert_change`` so the JsonStore write hook (checkpoint snapshot) fires once
per change, mirroring the other ``apply_*_change`` choke points. ai/tools call the
``alert_store()`` factory rather than importing db directly.
"""

from __future__ import annotations

import logging

from backend.core.errors import NotFoundError, ValidationError
from backend.core.write_receipt import record_write
from backend.db.alert_store import AlertStore, norm_op, norm_value
from backend.services import notify_routes

logger = logging.getLogger(__name__)


def alert_store() -> AlertStore:
    return AlertStore()


# ── Reads ──────────────────────────────────────────────────────────────────────


def list_alerts(ticker: str | None = None) -> list[dict]:
    store = alert_store()
    return _routed(store.for_ticker(ticker) if ticker else store.all())


def alerts_by_ticker() -> dict[str, list[dict]]:
    """{UPPER_ticker: [alert,...]} — the shape the monitor alert lane consumes."""
    grouped = alert_store().by_ticker()
    routed = iter(_routed([row for rows in grouped.values() for row in rows]))
    return {ticker: [next(routed) for _ in rows] for ticker, rows in grouped.items()}


def _follows(row: dict) -> bool:
    """Whether an alert goes where Settings' price-alert row goes now: it was never given
    channels of its own. A row from before the flag with no channels counts as never given."""
    return bool(row.get("follows", not row.get("channels")))


def _routed(rows: list[dict]) -> list[dict]:
    """With flag ``notify_user`` on, each alert as it would be sent now: ``follows``, and the
    channels that means today. The stored rows are unchanged, and so is every read with it off."""
    if not notify_routes.lucius_enabled() or not rows:
        return rows
    default: list[str] = []
    if any(_follows(row) for row in rows):
        default = notify_routes.channels_for(notify_routes.PRICE_ALERTS)
    return [
        {**row, "follows": True, "channels": list(default)}
        if _follows(row)
        else {**row, "follows": False}
        for row in rows
    ]


def _with_follows(change: dict, *, creating: bool) -> dict:
    """Settle ``follows`` on a write (flag on). Channels given = the alert's own; ``follows: true``,
    or a new alert without channels, follows. A follower still stores today's channels, which is
    what it uses if the flag is turned off."""
    change = dict(change)
    asked = change.pop("follows", None)
    if not notify_routes.lucius_enabled():
        return change
    if asked or (creating and change.get("channels") is None):
        channels = notify_routes.channels_for(notify_routes.PRICE_ALERTS)
        return {**change, "channels": channels, "follows": True}
    if change.get("channels") is not None:
        return {**change, "follows": False}
    return change


# ── Write choke point ────────────────────────────────────────────────────────


def apply_alert_change(change: dict) -> dict:
    """The ONLY alert mutation entry point. change = {type: create|update|delete, ...}."""
    kind = change.get("type")
    store = alert_store()
    if "channels" in change and change["channels"] is not None:
        change = {**change, "channels": notify_routes.normalize_channels(change["channels"])}
    if kind == "create":
        change = _with_follows(change, creating=True)
        if change.get("channels") is None:
            # A new alert starts from the user's price-alert default, then owns its channels.
            change = {**change, "channels": notify_routes.channels_for(notify_routes.PRICE_ALERTS)}
        created = store.create(change)
        _record(created.get("id") or "", "create")
        return _routed([created])[0]
    if kind == "update":
        change = _with_follows(change, creating=False)
        alert_id = change.get("id") or ""
        updated = store.update(alert_id, change)
        if updated is None:
            raise NotFoundError(f"alert {alert_id!r} not found")
        _record(updated.get("id") or alert_id, "update")
        return _routed([updated])[0]
    if kind == "delete":
        alert_id = change.get("id") or ""
        if not store.delete(alert_id):
            raise NotFoundError(f"alert {alert_id!r} not found")
        _record(alert_id, "delete")
        return {"id": alert_id, "deleted": True}
    raise ValidationError(f"unknown alert change type {kind!r}")


def _record(alert_id: str, op: str) -> None:
    """Report this alert write onto the turn's receipt (a no-op outside an assistant turn).
    Never raises — a mechanism that only DESCRIBES a write must not be able to fail it."""
    try:
        record_write(op, alert_id, entity_type="alert")
    except Exception:  # noqa: BLE001
        pass


# ── One-time migration: lift embedded watchlist price_alerts into the store ──────


def _coerce_condition(cond: object) -> tuple[str, float]:
    """Normalize a stored alert condition to (op, value).

    Accepts the canonical {op, value, note} and the dead-but-possible legacy
    {direction: above|below, target} shape (only ever seen in the example fixture)."""
    if not isinstance(cond, dict):
        raise ValidationError("price_alert condition is not an object")
    if cond.get("op") is not None and cond.get("value") is not None:
        return norm_op(cond["op"]), norm_value(cond["value"])
    direction = cond.get("direction")
    if direction in ("above", "below") and cond.get("target") is not None:
        return (">=" if direction == "above" else "<="), norm_value(cond["target"])
    raise ValidationError(f"unrecognized price_alert shape: {sorted(cond)}")
