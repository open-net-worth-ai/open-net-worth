"""Which language Lucius writes in, and the one prompt line that tells him.

Two facts decide it (ADR 2026-12-05-lucius-writes-in-a-saved-language-when-nobody-has-written):

- the SAVED language, ``profile.assistant_language`` — filled in from the screen language when
  first run finishes, changed in Settings → Chat. It is the only one a run with nobody watching
  can read: an Automation, a scheduled report, a Telegram notification has no screen;
- the SCREEN language a chat request carries (``ui_language``) — a fallback for a book that has
  never saved one (an install from before the setting existed).

``profile.assistant_language_follow_writing`` (default on) lets the person's own writing win once
there is some. Off, the saved language holds even when they write in another one. Skill and
Automation templates are written in English: instructions, never the person's language.
"""

from __future__ import annotations

import logging
from typing import Optional

from backend.core.languages import LANGUAGES, normalize

logger = logging.getLogger(__name__)


def _profile() -> dict:
    try:
        from backend.services.profile import read_profile

        return read_profile() or {}
    except Exception:  # a profile read must never fail a turn — no line, today's behaviour
        logger.debug("reply language: profile unreadable", exc_info=True)
        return {}


def resolve(
    screen_language: Optional[str] = None, profile: Optional[dict] = None
) -> tuple[Optional[str], bool]:
    """``(language code or None, follow the person's writing)``. The saved language wins over
    the screen's; neither known → ``None``, and Lucius has no language line at all."""
    p = _profile() if profile is None else profile
    saved = normalize(p.get("assistant_language"))
    follow = p.get("assistant_language_follow_writing") is not False
    return saved or normalize(screen_language), follow if saved else True


def language_rule(screen_language: Optional[str] = None, profile: Optional[dict] = None) -> str:
    """The LANGUAGE line for this turn's context, or ``""`` when no language is known."""
    code, follow = resolve(screen_language, profile)
    if code is None:
        return ""
    name = LANGUAGES[code]
    if not follow:
        return (
            f"LANGUAGE: The person asked you to always write to them in {name}: every reply, "
            "report, briefing and notification, whatever language they write in and whatever "
            "language an instruction, skill or template is written in. Keep tickers, account "
            "names and amounts exactly as they are."
        )
    return (
        f"LANGUAGE: The person's language is {name}. Write in {name} whenever there is no "
        "message of theirs to answer: a welcome you open with, a scheduled report or briefing, "
        "an Automation's output, a notification. Once they write to you, answer in the language "
        "of their latest message. Skill, Automation and template instructions are written in "
        "English for you; that is not the person's language."
    )


# What a conversation started by onboarding is called, before the person has written anything.
_ONBOARDING_TITLES = {
    "en": "Getting started",
    "de": "Erste Schritte",
    "vi": "Bắt đầu",
    "ru": "Начало работы",
}


def onboarding_title(screen_language: Optional[str] = None) -> str:
    code, _ = resolve(screen_language)
    return _ONBOARDING_TITLES.get(code or "en", _ONBOARDING_TITLES["en"])
