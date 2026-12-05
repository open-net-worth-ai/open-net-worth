"""Interface text a server read hands the screen, in a form the screen can translate.

A read that builds a sentence for the UI still returns its English (Lucius, MCP and an older
client read that); beside it, ``ui_msg`` gives the frontend catalog key and the values that
rebuild the sentence in the interface language (``tServer`` in ``frontend/src/i18n``). A value
may itself be a ``ui_msg`` (an asset class, a direction), so the parts translate too.

Every key passed here must exist in ``frontend/src/i18n/locales/en/`` —
``tests/test_ui_text_keys.py`` fails otherwise. Docs: ``docs/TRANSLATING.md``.
"""

from __future__ import annotations

from typing import Any


def ui_msg(key: str, /, **vars: Any) -> dict[str, Any]:
    """``{"key": key, "vars": {...}}`` — the translatable twin of an English sentence."""
    return {"key": key, "vars": vars} if vars else {"key": key}
