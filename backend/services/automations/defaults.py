"""The Automations a new install starts with.

The specs are ``default_automations.json`` — the Recommended templates of the Automations
gallery (``automationTemplates.ts``; a vitest fails when the two drift). They are seeded ONCE,
on a fresh instance, whatever connectors are set up: a report with no Telegram or webhook shows
in the app instead. A deleted one stays gone — nothing re-seeds an instance that is not fresh.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

from backend.db.automation_store import AutomationStore

from .service import create_system_automation

logger = logging.getLogger(__name__)

_SPECS_PATH = Path(__file__).with_name("default_automations.json")
_SYSTEM_KEY_PREFIX = "default:"


def default_automation_specs() -> list[dict]:
    return json.loads(_SPECS_PATH.read_text(encoding="utf-8"))


def seed_default_automations() -> list[str]:
    """Create every default Automation not already present. Returns the keys created.

    Best-effort per Automation: one that fails to validate never blocks the others or boot."""
    created: list[str] = []
    for spec in default_automation_specs():
        key = spec["key"]
        automation = {field: value for field, value in spec.items() if field != "key"}
        try:
            _, was_created = create_system_automation(
                automation, system_key=f"{_SYSTEM_KEY_PREFIX}{key}"
            )
        except Exception:
            logger.exception("default Automation %s failed to seed (non-fatal)", key)
            continue
        if was_created:
            created.append(key)
    return created


def has_no_automations() -> bool:
    return not AutomationStore().all_persisted()
