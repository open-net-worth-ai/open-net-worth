"""Plan and Commitments errors a person can trigger carry ``detail_i18n`` beside the English
``detail`` (backend/api/error_i18n.py), and that English is unchanged."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.api import error_i18n
from backend.api.commitments_api import router as commitments_router
from backend.api.planning import router as planning_router
from backend.db.profile_store import ProfileStore
from backend.services import envelopes as envelopes_service
from backend.services import ledger as svc
from backend.services import planning


@pytest.fixture
def client(monkeypatch, db_isolated):
    monkeypatch.setattr(planning, "load_fx_cache", lambda: {"SGD": 1.0})
    monkeypatch.setattr(svc, "base_currency", lambda: "SGD")
    ProfileStore().set_raw({"base_currency": "SGD"})
    envelopes_service.ensure_envelopes_migrated()
    app = FastAPI()
    error_i18n.install(app)
    app.include_router(planning_router)
    app.include_router(commitments_router)
    return TestClient(app)


def test_unknown_commitment_is_translatable(client):
    r = client.get("/api/commitments/nope")
    assert r.status_code == 404
    assert r.json() == {
        "detail": "Commitment not found",
        "detail_i18n": {"key": "commitments.error.notFound"},
    }


def test_a_domain_error_behind_a_planning_route_is_translatable(client):
    r = client.post(
        "/api/planning/move",
        json={
            "month": "2026-06",
            "from_envelope_id": "env_nope",
            "to_envelope_id": "env_other",
            "amount": 5,
        },
    )
    assert r.status_code == 422
    body = r.json()
    assert body["detail"].startswith("'env_nope' is not a known envelope")
    assert body["detail_i18n"] == {"key": "plan.error.envelopeUnknown", "vars": {"ref": "env_nope"}}


def test_a_moving_amount_that_is_not_positive_is_translatable(client):
    r = client.post(
        "/api/planning/move",
        json={
            "month": "2026-06",
            "from_envelope_id": "__rta",
            "to_envelope_id": "env_x",
            "amount": 0,
        },
    )
    assert r.status_code == 422
    assert r.json()["detail"] == "move amount must be greater than 0"
    assert r.json()["detail_i18n"] == {"key": "plan.error.moveAmountPositive"}
