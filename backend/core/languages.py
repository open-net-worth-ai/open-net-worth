"""The languages the interface ships in, which are also the languages Lucius can be set to.

Mirrors the keys of ``LOCALES`` in ``frontend/src/i18n/index.ts``; a test fails when they drift.
A code from anywhere else (a request body, a stored profile) is trusted only after ``normalize``.
"""

from __future__ import annotations

from typing import Literal, Optional

LanguageCode = Literal["en", "de", "vi", "ru"]

# The English name a prompt uses, then the language's own name in brackets.
LANGUAGES: dict[str, str] = {
    "en": "English",
    "de": "German (Deutsch)",
    "vi": "Vietnamese (Tiếng Việt)",
    "ru": "Russian (Русский)",
}


def normalize(code: object) -> Optional[str]:
    """``code`` if it names a shipped language, else ``None``."""
    return code if isinstance(code, str) and code in LANGUAGES else None
