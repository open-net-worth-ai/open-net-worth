# Translating the interface

The interface text lives in flat JSON files, one per language, in
[`frontend/src/i18n/locales/`](../frontend/src/i18n/locales/). English (`en.json`) is the
source and the only file every key must be in. Shipped: `en`, `de` (German), `vi` (Vietnamese).

## Improving a translation

Edit the value in `de.json` / `vi.json` and open a PR. Keep:

- the **key** unchanged (`"appearance.language"`);
- every **placeholder** in braces exactly as in English (`{tab}`, `{status}`). A test fails if
  one is dropped, renamed or added;
- the finance meaning, not the literal words. "Investments" is *Depot* in German, not
  *Investitionen*; a term the app uses in a specific sense (envelope, vest, lot) needs the word
  a person managing their money there would use.

A key a language does not have yet shows the English text — per key, never per screen — so a
partial file is safe to ship.

### Counts (plurals)

A message with a number uses ICU's plural form; `#` is the number:

```json
"positions.count": "{count, plural, one {# position} other {# positions}}"
```

Each language lists the forms its grammar needs (`one`/`other` in German; only `other` in
Vietnamese; `few`/`many` in Polish or Russian), plus `=0`-style exact matches. Every plural must
have an `other` form; a test checks it.

## Adding a language

1. Copy `en.json` to `<code>.json` (an ISO 639-1 code: `fr`, `es`, `ja`) and translate the values.
2. Register it in [`frontend/src/i18n/index.ts`](../frontend/src/i18n/index.ts) under `LOCALES`,
   with the language's own name (`fr: { name: 'Français', messages: fr as Catalog }`).
3. Add it to the option list the Appearance test expects
   (`AppearanceSection.theme.test.tsx`) and to the languages named in
   [`docs/product/features/settings.md`](product/features/settings.md).
4. `cd frontend && npx vitest run src/i18n` checks the new file.

## Moving a screen's text into the catalogs (for developers)

Most screens still have English text inline. To move one:

1. Add each string to `en.json` under a key named for where it lives (`budget.assign.title`),
   then the translations you can provide to the other files (or leave them for a translator).
2. In the component, `const t = useT()` (from `src/i18n`) and replace the literal with
   `t('budget.assign.title')`; dynamic parts are placeholders: `t('nav.loading', { tab })`, counts are plurals (above).
   Non-React code uses the module-level `t()`, which does not re-render on a language change.
3. A test that finds text by its English label keeps working: tests run in English.

Out of scope for the catalogs: amounts and dates (formatted by `utils/format.ts`, which follows
the **Currency & format** setting, not the interface language), Lucius's own replies (it answers
in the language you write in), and text sent to Lucius as screen context (`data-ctx-screen`),
which stays English. Decision record:
[`docs/adr/2026-12-02-the-interface-language-is-a-per-device-choice-over-flat-locale-files.md`](adr/2026-12-02-the-interface-language-is-a-per-device-choice-over-flat-locale-files.md).
