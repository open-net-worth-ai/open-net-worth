"""A new install starts with the Recommended Automations on, whatever connectors exist."""

from __future__ import annotations

import pytest

from backend.db.automation_store import AutomationStore
from backend.services.automations import defaults
from backend.services.automations.service import (
    apply_automation_change,
    register_automation_cleanup,
)

EXPECTED_KEYS = [
    "mail_digest",
    "daily-briefing",
    "weekly-report",
    "monthly-report",
    "statements-reminder",
]


@pytest.fixture
def isolated_automation_paths(db_isolated):
    from backend.core.automation_runner import register_automation_session_materializer

    register_automation_cleanup(None)
    register_automation_session_materializer(
        lambda run, automation: str(run.get("session_id") or f"automation-run-{run['id']}")
    )
    yield
    register_automation_cleanup(None)
    register_automation_session_materializer(None)


def test_seeds_every_default_active_with_no_connector(isolated_automation_paths):
    assert defaults.has_no_automations()

    assert defaults.seed_default_automations() == EXPECTED_KEYS

    rows = AutomationStore().all_persisted()
    assert sorted(row["name"] for row in rows) == sorted(
        spec["name"] for spec in defaults.default_automation_specs()
    )
    for row in rows:
        assert row["status"] == "active"
        assert row["trigger"]["kind"] == "schedule"
        assert row["permission_mode"] == "auto"
        assert row["provenance"]["source"] == "system"
        assert row["provenance"]["system_key"].startswith("default:")
    assert not defaults.has_no_automations()


def test_seeding_twice_creates_nothing_new(isolated_automation_paths):
    defaults.seed_default_automations()

    assert defaults.seed_default_automations() == []
    assert len(AutomationStore().all_persisted()) == len(EXPECTED_KEYS)


def test_reports_keep_their_first_run_permissions(isolated_automation_paths):
    """Nobody is there at 9am: each one's own sends must not wait on the Auto judge."""
    defaults.seed_default_automations()

    for row in AutomationStore().all_persisted():
        tools = {tool for grant in row["always_allowed"] for tool in grant.get("tools", [])}
        assert {"telegram_send_message", "webhook_send_message"} <= tools, row["name"]


def test_a_deleted_default_is_not_recreated_once_the_install_has_automations(
    isolated_automation_paths,
):
    defaults.seed_default_automations()
    briefing = next(
        row for row in AutomationStore().all_persisted() if row["name"] == "Daily briefing"
    )
    apply_automation_change({"op": "delete", "id": briefing["id"]})

    # Boot seeds only when the install has no Automations at all.
    assert not defaults.has_no_automations()
