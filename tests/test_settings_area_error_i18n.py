"""Errors a person triggers from Settings, Connectors, Automations, Skills, Documents and Chat
carry ``detail_i18n`` beside their English ``detail`` (backend/api/error_i18n.py)."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient


@pytest.fixture
def client(db_isolated, monkeypatch):
    monkeypatch.setenv("ONW_DISABLE_TELEGRAM", "1")
    from backend.api import automations, connectors_api, error_i18n, skills, vault

    app = FastAPI()
    error_i18n.install(app)
    for module in (automations, connectors_api, skills, vault):
        app.include_router(module.router)
    return TestClient(app)


def test_unknown_connector_names_the_catalog_key(client):
    res = client.get("/api/connectors/nope")
    assert res.status_code == 404
    body = res.json()
    assert body["detail"] == "unknown connector: nope"
    assert body["detail_i18n"] == {
        "key": "connectors.error.unknownConnector",
        "vars": {"id": "nope"},
    }


def test_skill_not_found_is_translatable(client):
    res = client.get("/api/skills/missing-skill")
    assert res.status_code == 404
    assert res.json()["detail"] == "Skill not found"
    assert res.json()["detail_i18n"] == {"key": "skills.error.notFound"}


def test_automation_run_not_found_is_translatable(client):
    res = client.get("/api/automations/auto_x/runs/run_x")
    assert res.status_code == 404
    assert res.json()["detail_i18n"] == {"key": "automations.error.runNotFound"}


def test_vault_missing_document_is_translatable(client):
    res = client.get("/api/vault/items/file-att_missing")
    assert res.status_code == 404
    body = res.json()
    assert body["detail_i18n"]["key"] == "vault.error.noDocument"
    assert body["detail_i18n"]["vars"] == {"id": "'file-att_missing'"}
