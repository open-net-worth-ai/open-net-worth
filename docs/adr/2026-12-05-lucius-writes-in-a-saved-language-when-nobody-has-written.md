---
title: Lucius writes in a saved language when nobody has written
status: Accepted
date: 2026-12-05
deciders: repo owner + Claude
---

# Lucius writes in a saved language when nobody has written

## Context

Since the interface became translatable (ADR
`2026-12-02-the-interface-language-is-a-per-device-choice-over-flat-locale-files`), its point 7 has
relied on "Lucius already answers in the user's language". That holds once the person has written.
It fails whenever Lucius writes first:

- **The onboarding welcome.** First run opens the conversation with a hidden trigger
  (`__ONBOARDING_INIT__`) and no user text. A Russian screen got an English welcome.
- **The first-step buttons.** The onboarding menu's five chips were fixed English strings, and the
  menu was recognised by English words in Lucius's message. A menu written in Russian got no
  buttons at all.
- **Everything unattended.** Automations, scheduled reports and briefings, and Telegram
  notifications run on the server with no screen. The only text the model sees is the
  Automation's or skill's English instructions, so it writes in English.

The interface language lives in the browser (`localStorage`), so the server cannot read it for an
unattended run.

## Decision

1. **A saved language on the server.** `profile.assistant_language` (`en | de | vi | ru`, `None` =
   never saved) and `profile.assistant_language_follow_writing` (default `true`). First run saves
   the screen's language there, in the same `PUT /api/profile` as the base currency, before the
   onboarding turn starts. **Settings → Chat → Lucius's language** changes it.
2. **One resolver, one prompt line.** `ai/reply_language.py` decides the language and writes a
   `LANGUAGE:` line into the per-turn context of the full prompt (`build_system_prompt`) and the
   lean unattended one (`build_lean_system_prompt`). Per turn, not in the cached prefix: the
   screen language can change between turns. With no known language there is no line, which is
   exactly the behaviour before this change.
3. **Precedence.** With follow-writing on, the person's latest message wins once there is one; the
   saved language covers everything with no message to match. With it off, the saved language
   holds even when they write in another one. The saved language wins over the screen's.
4. **The screen language as a fallback.** `POST /api/chat` carries `ui_language`. It is used only
   when nothing is saved (an install from before this setting). A validator turns anything but a
   shipped code into `None`: the value reaches the prompt, so it can never carry free text, and an
   unknown code from a newer client never fails the message with a 422.
5. **Templates stay in English.** Skill and Automation instructions are instructions to the model,
   not text the person reads, so they are not translated; the prompt line says so. What the person
   reads about them is translated in the interface: a built-in Automation shows its template's
   translated name and description while its stored text is still the template's English.
6. **The onboarding menu in every language.** `chat_suggestions._ONBOARDING_MENUS` holds the five
   chips and the topic words per shipped language. The menu is recognised in whichever language
   names the most topics, and answered with that language's chips.
7. **Settings, not the always-loaded tool.** `update_profile` is in every turn's default tool
   offer, which is at its size budget. "Always answer me in Russian" said in chat stays a standing
   instruction in the profile notes, as before.

## Consequences

- One language per book for unattended output. Several people sharing a book (ADR 2026-12-02,
  point 5) each get chat answers in their own language, because their writing wins, but Automations
  and reports come in the saved one.
- `core/languages.py` must list the same codes as `LOCALES` in `frontend/src/i18n/index.ts`; a test
  fails on drift, and a new language also needs its onboarding menu and onboarding title.
- The prompt line is an instruction, not a guarantee. A model can still slip into the template's
  language; only a live run against a real model measures how often.
- Server-written fixed text beyond the onboarding title (error details, cards, docs pages) is still
  English.
