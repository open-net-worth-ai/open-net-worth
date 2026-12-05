"""An error response carries ``detail_i18n`` beside its English ``detail`` when the error has
interface text, and only then (backend/api/error_i18n.py)."""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from backend.api import error_i18n
from backend.api.error_i18n import ui_error
from backend.core.errors import NotFoundError, ValidationError
from backend.core.ui_text import ui_msg

UI = ui_msg("accounts.error.accountNotFound")


def _client() -> TestClient:
    app = FastAPI()
    error_i18n.install(app)

    @app.get("/wrapped")
    def wrapped():
        try:
            raise NotFoundError("Account not found", ui=UI)
        except NotFoundError as exc:
            raise HTTPException(404, detail=str(exc)) from exc

    @app.get("/reworded")
    def reworded():
        try:
            raise NotFoundError("Account not found", ui=UI)
        except NotFoundError as exc:
            raise HTTPException(404, detail="Something else entirely") from exc

    @app.get("/direct")
    def direct():
        raise ui_error(404, "Account not found", UI)

    @app.get("/plain")
    def plain():
        try:
            raise ValidationError("bad")
        except ValidationError as exc:
            raise HTTPException(422, detail=str(exc), headers={"X-Probe": "1"}) from exc

    return TestClient(app)


def test_a_wrapped_domain_error_carries_its_interface_text():
    r = _client().get("/wrapped")
    assert r.status_code == 404
    assert r.json() == {"detail": "Account not found", "detail_i18n": UI}


def test_ui_error_carries_its_interface_text():
    assert _client().get("/direct").json()["detail_i18n"] == UI


def test_a_router_that_rewords_the_error_is_not_given_its_translation():
    assert _client().get("/reworded").json() == {"detail": "Something else entirely"}


def test_an_error_without_interface_text_is_unchanged():
    r = _client().get("/plain")
    assert r.json() == {"detail": "bad"}
    assert r.headers["X-Probe"] == "1"


def test_unknown_route_404_is_unchanged():
    assert _client().get("/nope").json() == {"detail": "Not Found"}


def test_a_tool_result_never_shows_the_model_the_screen_key():
    from backend.ai.tools.registry import _compact_json

    text = '{"error": "Lot not found", "error_ui": {"key": "investments.error.lotNotFound"}}'
    assert _compact_json(text) == '{"error":"Lot not found"}'
    assert _compact_json("[1, 2]") == "[1,2]"
    assert _compact_json("not json") == "not json"


def test_ui_msg_takes_a_value_named_key():
    assert ui_msg("a.b", key="x") == {"key": "a.b", "vars": {"key": "x"}}
