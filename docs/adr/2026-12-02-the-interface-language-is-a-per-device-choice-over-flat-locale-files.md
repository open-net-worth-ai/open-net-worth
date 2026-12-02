---
title: The interface language is a per-device choice over flat locale files
status: Accepted
date: 2026-12-02
deciders: repo owner + Claude
---

# The interface language is a per-device choice over flat locale files

## Context

Every interface string is inline English in the components. Issue #224 asks for a German UI and
a structure other languages can join; the owner also wants Vietnamese. Number, date and currency
formatting already follow a locale (`utils/format.ts`, the **Currency & format** setting), so
only the text is missing. Contributors offering a translation do not want to translate strings
that are still inline, because the next refactor would lose their work.

## Decision

1. **Flat JSON catalogs, English as the source.** `frontend/src/i18n/locales/<code>.json`, one
   flat `"area.thing": "text"` map per language. `MessageKey` is derived from `en.json`, so a
   call with a key English does not have fails the typecheck. A key another language lacks falls
   back to English at runtime, so a partial translation ships safely and screens move over one
   at a time.
2. **No i18n library.** `src/i18n/index.ts` is a small module: `t`, `useT`, `{name}`
   placeholders, ICU's plural subset (`{count, plural, one {# x} other {# xs}}`, chosen by
   `Intl.PluralRules`, added before the catalogs grow, at the German reviewer's suggestion) and a
   `useSyncExternalStore` subscription. If a message ever needs more of ICU (select, nested
   number formats), adopting a library is an import change behind the same `t()`.
3. **Per device, not per instance or per profile.** Stored in `localStorage` (`onw-locale`),
   like the theme; no choice means the browser's first shipped language, else English. Several
   people can share one book (a household, family members), each on their own device: a
   per-instance or per-profile language would force one language on all of them. The choice
   stamps `<html lang>`.
4. **The interface language does not change formatting.** Numbers and dates keep the
   **Currency & format** preference. A German speaker may want `1,234.56`, and the existing
   "browser default" formatting already serves most people.
5. **What stays English:** Lucius's screen context (`data-ctx-screen`), error-boundary labels in
   crash reports, and anything sent to the server. Lucius already answers in the user's language.
6. **Tests guard the catalogs:** no key outside English, the same placeholders as English, no
   blank values (`src/i18n/i18n.test.ts`).

The first slice moves the navigation (sidebar, rail, mobile bar, tab titles) and Settings →
Appearance, where the picker lives. The `de` and `vi` texts are a first pass for native
speakers to review. How to translate and how to move a screen over: `docs/TRANSLATING.md`.

## Consequences

- Until a screen is moved, a German or Vietnamese user sees mixed languages; the setting's help
  text says so.
- A test that finds text by its English label still passes, since tests run with an English
  browser language.
- Server-written text (toasts from API errors, Lucius cards, docs pages) is not covered; it
  needs its own decision if it is to be translated.
