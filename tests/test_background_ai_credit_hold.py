"""Out of Open Net Worth AI credit: background AI work stops instead of retrying refused calls.

On 2026-12-12 an agent whose credit was used up kept running the analyst and the price-move
narration: each refused call was retried twice with weaker formats, and each row redid its
preparation first. That held the machine at its CPU allowance and every screen waited behind it.
"""

from __future__ import annotations

import asyncio
import json
from types import SimpleNamespace as NS

import httpx
import openai
import pytest

import backend.services.onw_ai as credit_service
from backend.core import llm_seam
from tests.test_analyst_sweep import _seed_pending_row, _seed_signal, _stub_analyst

BASE = "http://10.99.0.1:4000/v1"
CREDIT_URL = "http://10.99.0.1:8099/internal/agents/ai-credit"
_BUDGET = {"error": {"message": "the AI credit is used up", "type": "budget_exceeded"}}


@pytest.fixture
def managed(monkeypatch, db_isolated):
    monkeypatch.delenv("ONW_TEST_DEFAULT_MODEL", raising=False)
    monkeypatch.setenv("ONW_AI_BASE_URL", BASE)
    monkeypatch.setenv("ONW_AI_KEY", "sk-test-managed-key")
    monkeypatch.setenv("ONW_AI_MODELS", json.dumps([{"id": "acme-flash", "label": "Acme"}]))
    monkeypatch.setenv("ONW_AI_CREDIT_URL", CREDIT_URL)
    monkeypatch.setattr(credit_service, "_cached", None)
    monkeypatch.setattr(credit_service, "_held_until", None)
    monkeypatch.setattr(credit_service, "_refresh_credit_soon", lambda _url: None)
    return monkeypatch


def _refusal() -> openai.UnprocessableEntityError:
    request = httpx.Request("POST", BASE + "/chat/completions")
    response = httpx.Response(422, request=request, json=_BUDGET)
    return openai.UnprocessableEntityError("Error code: 422", response=response, body=_BUDGET)


def _hold() -> None:
    assert credit_service.record_out_of_credit(_refusal())


def test_background_work_is_held_only_on_onw_ai(managed):
    assert not credit_service.background_ai_held()
    _hold()
    assert credit_service.background_ai_held()  # the instance default is Open Net Worth AI
    assert credit_service.background_ai_held("onw_ai:acme-flash")
    assert not credit_service.background_ai_held("anthropic:claude-haiku-5-5")


def test_credit_seen_again_lifts_the_background_hold(managed):
    _hold()
    managed.setattr(
        credit_service,
        "httpx",
        NS(get=lambda *_a, **_k: httpx.Response(200, json={"remaining_usd": 4, "limit_usd": 10})),
    )
    credit_service._portal_credit(CREDIT_URL)
    assert not credit_service.background_ai_held()


def _provider_calling(create):
    from backend.ai.models.openai_provider import OpenAIProvider

    provider = OpenAIProvider(base_url=BASE, api_key="sk-test-managed-key")
    provider._client = NS(chat=NS(completions=NS(create=create)))
    return provider


@pytest.mark.asyncio
async def test_a_credit_refusal_is_not_retried_with_weaker_formats(managed):
    calls: list[dict] = []

    async def create(**kwargs):
        calls.append(kwargs)
        raise _refusal()

    provider = _provider_calling(create)
    with pytest.raises(openai.UnprocessableEntityError):
        await provider.complete(
            "hi", model="acme-flash", response_format={"type": "json_schema", "json_schema": {}}
        )
    assert len(calls) == 1


@pytest.mark.asyncio
async def test_a_rejected_field_still_degrades(managed):
    calls: list[dict] = []
    request = httpx.Request("POST", BASE + "/chat/completions")

    async def create(**kwargs):
        calls.append(kwargs)
        body = {"error": {"message": "response_format is not supported", "type": "invalid"}}
        raise openai.BadRequestError(
            "Error code: 400", response=httpx.Response(400, request=request, json=body), body=body
        )

    provider = _provider_calling(create)
    with pytest.raises(openai.BadRequestError):
        await provider.complete("hi", model="acme-flash", response_format={"type": "json_object"})
    assert len(calls) == 2  # the field, then plain


@pytest.mark.asyncio
async def test_the_background_seam_sends_nothing_while_held(managed):
    import backend.ai.assistant as assistant
    import backend.ai.tools  # noqa: F401  registers the provider on the seam

    sent: list[str] = []
    managed.setattr(assistant, "get_provider", lambda *_a: sent.append("call"))
    _hold()
    with pytest.raises(llm_seam.AICreditHeld):
        await llm_seam.complete("hi", source="analyst")
    assert sent == []


@pytest.mark.asyncio
async def test_a_refusal_on_the_background_seam_starts_the_hold(managed):
    import backend.ai.assistant as assistant
    import backend.ai.tools  # noqa: F401  registers the provider on the seam

    async def refused(*_a, **_k):
        raise _refusal()

    managed.setattr(assistant, "get_provider", lambda *_a: NS(complete=refused))
    with pytest.raises(openai.UnprocessableEntityError):
        await llm_seam.complete("hi", source="analyst")
    assert credit_service.background_ai_held()


def test_the_analyst_leaves_rows_pending_while_held(tmp_path, managed, db_isolated):
    import backend.db.pending_analysis_store as pas_mod
    import backend.monitoring.analyst as analyst_mod

    _stub_analyst(managed, tmp_path, db_isolated, llm_response=RuntimeError("never reached"))
    _seed_signal(tmp_path, db_isolated)
    row = _seed_pending_row(tmp_path, db_isolated)
    _hold()

    assert asyncio.run(analyst_mod.run_analysis_sweep()) == 0
    pending = pas_mod.PendingAnalysisStore().pending(10)
    assert [r["id"] for r in pending] == [row["id"]]


def test_the_analyst_checks_its_own_task_model(tmp_path, managed, db_isolated):
    """Chat on another provider, analysis pinned to Open Net Worth AI: the sweep still pauses."""
    import backend.db.pending_analysis_store as pas_mod
    import backend.monitoring.analyst as analyst_mod

    _stub_analyst(managed, tmp_path, db_isolated, llm_response=RuntimeError("never reached"))
    managed.setattr(analyst_mod, "_analysis_model", lambda: "onw_ai:acme-flash")
    managed.setattr(
        credit_service.ModelConfigStore, "default_provider_key", lambda self: "anthropic"
    )
    _seed_signal(tmp_path, db_isolated)
    row = _seed_pending_row(tmp_path, db_isolated)
    _hold()

    assert not credit_service.background_ai_held()  # the default provider isn't held
    assert asyncio.run(analyst_mod.run_analysis_sweep()) == 0
    assert [r["id"] for r in pas_mod.PendingAnalysisStore().pending(10)] == [row["id"]]


def test_a_fraction_of_a_cent_does_not_lift_the_hold(managed):
    """The portal reports $0.0003 left; the relay refuses at that level, so the hold stays."""
    _hold()

    def answer(remaining):
        body = {
            "remaining_usd": remaining,
            "limit_usd": 10,
            "resets_at": "2027-01-05T00:00:00+00:00",
        }
        return NS(get=lambda *_a, **_k: httpx.Response(200, json=body))

    managed.setattr(credit_service, "httpx", answer(0.00029))
    credit_service._portal_credit(CREDIT_URL)
    assert credit_service.background_ai_held()

    managed.setattr(credit_service, "_cached", None)
    managed.setattr(credit_service, "httpx", answer(0.5))
    credit_service._portal_credit(CREDIT_URL)
    assert not credit_service.background_ai_held()
