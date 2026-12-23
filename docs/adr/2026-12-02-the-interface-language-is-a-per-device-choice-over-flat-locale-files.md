---
title: The interface language is a per-device choice over flat locale files
status: Accepted
date: 2026-12-02
deciders: repo owner + Claude
---

# The interface language is a per-device choice over flat locale files

## Context

Every interface string was inline English in the components. Issue #224 asks for a German UI and
a structure other languages can join; the owner also wants Vietnamese, and wants the whole
interface translated at once rather than screen by screen. A first pass that translated only the
navigation and one Settings panel read as broken: a German user saw German in the sidebar and
English everywhere they clicked. Number, date and currency formatting already follow a locale
(`utils/format.ts`, the **Currency & format** setting), so only the text was missing.

## Decision

1. **Flat JSON catalogs, one file per area, English the source.**
   `frontend/src/i18n/locales/<lang>/<area>.json`, flat `"<area>.<where>.<what>": "text"` maps,
   merged at load (`import.meta.glob`). An area file holds only its own prefix; no key lives in
   two files. Areas let the interface be translated, and later reviewed by a native speaker, in
   independent pieces.
2. **Complete, not partial.** Every English key exists in every shipped language (a test fails
   otherwise), with the same placeholders and rich-text tags. A missing key still falls back to
   English per key at runtime, as a safety net, never as the plan.
3. **No inline interface text.** `scripts/check-i18n.mjs` (`npm run lint:i18n`, in CI and
   `make build`) fails on JSX text, text attributes, text-named properties and toasts that do not
   go through `t()`. A deliberate literal (a brand, a code sample) carries `// i18n-ignore`.
   Keys are plain strings, not a TypeScript union of every key; instead a test checks that every
   literal key the code uses (`t('…')`, `<Trans k="…">`, `…Key: '…'`) exists in English.
4. **No i18n library.** `src/i18n/` is small: `t`/`useT`, `{name}` placeholders, ICU's plural
   subset (`{count, plural, one {# x} other {# xs}}` via `Intl.PluralRules`, added at the German
   reviewer's suggestion), `<Trans>` for sentences with a link or bold part (`<link>…</link>`),
   and a `useSyncExternalStore` subscription. If a message ever needs more of ICU, adopting a
   library is an import change behind the same `t()`.
5. **Per device, not per instance or per profile.** Stored in `localStorage` (`onw-locale`),
   like the theme; no choice means the browser's first shipped language, else English. Several
   people can share one book, each on their own device: a per-instance or per-profile language
   would force one language on all of them. The choice stamps `<html lang>`.
6. **The interface language does not change formatting.** Numbers and dates keep the
   **Currency & format** preference.
7. **What stays English:** Lucius's screen context (`data-ctx-screen`), `TAB_LABELS`,
   error-boundary labels in crash reports, values the code compares or sends to the server, and
   server-written text (API error details, Lucius's messages and cards, the docs pages). Lucius
   already answers in the user's language.

Conventions and the de/vi finance glossary: `docs/TRANSLATING.md`.

## Consequences

- A new screen must add its text to `en`, `de` and `vi` together; CI enforces it.
- Tests run with an English browser language, so tests that find text by its English words still
  pass; a test needing another language sets the preference explicitly.
- The `de` and `vi` texts are a first pass written with a glossary; native speakers review them
  area by area through ordinary PRs to the catalog files.
- Server-written text is not covered; translating it needs its own decision.

## Amendment 2026-12-05 — server-written interface text carries a catalog key

The "needs its own decision" above, decided. Text the server builds for a screen, and the
error details a screen shows, keep their English (Lucius, MCP, API clients and logs read it)
and add the catalog key that rebuilds them in the interface language:

- A read puts `"i18n": {"<field>": ui_msg("area.x", **vars)}` beside the English field
  (`backend/core/ui_text.py`); the screen renders `tServer(text, msg)`. A var may itself be a
  message, so a sentence's parts translate too.
- An error is raised with `ui=ui_msg(...)` on the domain error, or `ui_error(...)` in a router.
  One app-wide handler (`backend/api/error_i18n.py`) adds `detail_i18n` beside `detail` — also
  when the router wrapped the domain error with `HTTPException(..., detail=str(exc)) from exc`,
  as long as it passed the same message on. `authFetch` replaces `detail` with the translation,
  so no caller that reads `detail` changes.
- Keys live in the frontend catalogs, never a second catalog on the server; an unknown key
  (a server newer than the client) shows the English. `tests/test_ui_text_keys.py` fails when a
  `ui_msg` key is missing from any language.

Rejected: translating on the server from an `Accept-Language` header — it needs the catalogs
inside the wheel and a second loader, and every non-browser caller would have to opt out.
Text a model writes (Lucius's answers, Intel stories) is not covered: it is not a template.
