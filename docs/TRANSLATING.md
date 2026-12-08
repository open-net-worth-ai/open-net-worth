# Translating the interface

All interface text lives in JSON catalogs under
[`frontend/src/i18n/locales/`](../frontend/src/i18n/locales/): one folder per language
(`en`, `de`, `vi`, `ru`, `es`, `zh`), one flat file per area of the app (`accounts.json`, `plan.json`, …).
English is the source. Every key of every area exists in every language: a test fails otherwise.

## Improving a translation

Edit the value in `locales/<lang>/<area>.json` (`de`, `vi`, `ru`, `es`, `zh`) and open a PR. Keep:

- the **key** unchanged (`"accounts.list.empty"`);
- every **placeholder** exactly as in English: `{name}`, `{count, plural, …}` and rich-text tags
  `<link>…</link>` / `<b>…</b>`. A test fails if one is dropped, renamed or added;
- the **glossary** below, so a term reads the same on every screen;
- the finance meaning, not the literal words.

### Counts (plurals)

A message with a number uses ICU's plural form; `#` is the number:

```json
"investments.positions.count": "{count, plural, one {# position} other {# positions}}"
```

Each language lists the forms its grammar needs (`one`/`other` in German; only `other` in
Vietnamese; `few`/`many` in Polish or Russian), plus `=0`-style exact matches. Every plural must
have an `other` form.

### Text with a link or bold word inside

`"Read <link>the guide</link> first."` — translate the words inside the tags too, keep the tags.

## Glossary

German uses the informal **du**, German quotes „…“, `–` for a dash. Vietnamese uses **bạn**.
Product names stay as they are: **Lucius**, **Open Net Worth**, **YNAB**, **Actual Budget**,
provider and bank names, **MCP**, **API**.

| English | Deutsch | Tiếng Việt |
|---|---|---|
| Account | Konto | Tài khoản |
| Accounts (tab) | Konten | Tài khoản |
| Assets (tab: property, vehicles, valuables) | Sachwerte | Tài sản |
| Asset (an owned item) | Sachwert | Tài sản |
| Investments (tab) | Depot | Đầu tư |
| Holding / position | Position | Vị thế |
| Lot | Tranche | Lô |
| Cost basis | Einstandswert | Giá vốn |
| Unrealized / realized gain | Unrealisierter / realisierter Gewinn | Lãi chưa thực hiện / đã thực hiện |
| P&L | G/V (Gewinn/Verlust) | Lãi/lỗ |
| Dividend | Dividende | Cổ tức |
| Watchlist | Beobachtungsliste | Danh sách theo dõi |
| Net worth | Nettovermögen | Tài sản ròng |
| Cash / Cash on hand | Bargeld / Liquidität | Tiền mặt / Tiền mặt sẵn có |
| Checking account | Girokonto | Tài khoản thanh toán |
| Savings account | Sparkonto | Tài khoản tiết kiệm |
| Fixed deposit | Festgeld | Tiền gửi có kỳ hạn |
| Brokerage account | Depotkonto | Tài khoản chứng khoán |
| Retirement account | Altersvorsorgekonto | Tài khoản hưu trí |
| Credit card | Kreditkarte | Thẻ tín dụng |
| Loan | Darlehen | Khoản vay |
| Receivable | Forderung | Khoản phải thu |
| Debt | Schulden | Nợ |
| Transaction | Buchung | Giao dịch |
| Transfer | Umbuchung | Chuyển khoản |
| Payee | Zahlungsempfänger | Người nhận |
| Category | Kategorie | Danh mục |
| Uncategorized | Ohne Kategorie | Chưa phân loại |
| Starting balance | Anfangssaldo | Số dư đầu kỳ |
| Balance | Saldo | Số dư |
| Cleared / uncleared | Bestätigt / unbestätigt | Đã đối soát / chưa đối soát |
| Reconcile | Abstimmen | Đối soát |
| Statement | Kontoauszug | Sao kê |
| Import | Import | Nhập |
| Base currency | Basiswährung | Tiền tệ cơ sở |
| Exchange rate (FX) | Wechselkurs | Tỷ giá |
| Budget | Budget | Ngân sách |
| Envelope | Umschlag | Phong bì |
| Ready to Assign | Zu verteilen | Sẵn sàng phân bổ |
| Assign / Assigned | Zuweisen / Zugewiesen | Phân bổ / Đã phân bổ |
| Activity | Aktivität | Hoạt động |
| Available | Verfügbar | Còn lại |
| Overspent | Überzogen | Chi vượt |
| Target / goal | Ziel | Mục tiêu |
| Plan (tab) | Planung | Kế hoạch |
| Cash flow | Cashflow | Dòng tiền |
| Runway | Reichweite | Thời gian trụ được |
| Retirement / FIRE | Ruhestand / FIRE | Nghỉ hưu / FIRE |
| Income | Einkommen | Thu nhập |
| Expense / spending | Ausgabe / Ausgaben | Chi tiêu |
| Saving (monthly) | Sparrate | Khoản tiết kiệm |
| Commitments (tab) | Verpflichtungen | Khoản phải trả |
| Due / overdue | Fällig / überfällig | Đến hạn / quá hạn |
| Installment | Rate | Kỳ trả góp |
| Grant (equity) | Zuteilung | Khoản cấp cổ phiếu |
| Vest / vesting | Vesting | Vesting (nhận quyền) |
| Option (contract) | Option | Quyền chọn |
| Paper trading / paper portfolio | Papierhandel / Musterdepot | Giao dịch giả lập / Danh mục giả lập |
| Order (buy/sell) | Order (Kauf/Verkauf) | Lệnh (mua/bán) |
| Intelligence (tab) | Marktlage | Tin thị trường |
| Story / signal / alert | Meldung / Signal / Alarm | Tin / Tín hiệu / Cảnh báo |
| Price alert | Kursalarm | Cảnh báo giá |
| Market data | Marktdaten | Dữ liệu thị trường |
| Ticker (status bar) | Kursticker | Bảng giá chạy |
| Dashboard (tab) | Übersicht | Tổng quan |
| Automations | Automatisierungen | Tự động hóa |
| Skills | Skills | Kỹ năng |
| Connectors | Anbindungen | Kết nối |
| Settings | Einstellungen | Cài đặt |
| Approve / Deny | Genehmigen / Ablehnen | Phê duyệt / Từ chối |
| Permission | Berechtigung | Quyền |
| Conversation | Unterhaltung | Cuộc trò chuyện |
| Model / Effort | Modell / Aufwand | Mô hình / Mức nỗ lực |
| Memory (Lucius) | Gedächtnis | Bộ nhớ |
| Document / attachment | Dokument / Anhang | Tài liệu / Tệp đính kèm |
| Private (file) | Privat | Riêng tư |
| Backup / restore | Sicherung / Wiederherstellen | Sao lưu / Khôi phục |
| Duplicate | Duplikat | Trùng lặp |
| Merge | Zusammenführen | Gộp |
| Undo | Rückgängig | Hoàn tác |
| Save / Cancel / Delete / Edit | Speichern / Abbrechen / Löschen / Bearbeiten | Lưu / Hủy / Xóa / Sửa |
| Loading… | Wird geladen … | Đang tải… |
| Something went wrong | Etwas ist schiefgelaufen | Đã xảy ra lỗi |
| Risk tolerance | Risikobereitschaft | Mức chấp nhận rủi ro |
| Tax residency | Steuerliche Ansässigkeit | Quốc gia đóng thuế |

## Adding a language

1. Copy `locales/en/` to `locales/<code>/` (an ISO 639-1 code: `fr`, `es`, `ja`) and translate.
2. Register it in [`frontend/src/i18n/index.ts`](../frontend/src/i18n/index.ts) (`CATALOG_FILES`
   and `LOCALES`, with the language's own name).
3. Add it to the option list the Appearance test expects
   (`AppearanceSection.theme.test.tsx`) and to the languages named in
   [`docs/product/features/settings.md`](product/features/settings.md).
4. `cd frontend && npx vitest run src/i18n` checks completeness, placeholders and duplicates.

## Writing interface text (for developers)

No interface text is written inline in a component: `npm run lint:i18n` (`scripts/check-i18n.mjs`)
fails on JSX text, text attributes (`placeholder`, `aria-label`, `title`, …), text-named
properties (`label:`, `help:`, …) and toasts that are not translated.

1. Add the English text to `locales/en/<area>.json` under `<area>.<where>.<what>`, and the German
   and Vietnamese to the same file in `de/` and `vi/`.
2. In a component, `const t = useT()` (from `src/i18n`) and `t('budget.assign.title')`;
   dynamic parts are placeholders, `t('nav.loading', { tab })`; counts are plurals; a sentence with
   a link or bold part is `<Trans k="…" values={{ link: (c) => <a …>{c}</a> }} />`.
3. Text defined outside a component (an options list, a constant) stores the KEY
   (`labelKey: 'settings.theme.dark'`) and is translated where it renders — never `t()` at
   module load, which would freeze the language of the first render.
4. Not interface text, so it stays English: values compared in code or sent to the server, ids,
   `data-*` attributes, CSS classes, log messages, Lucius's screen context (`data-ctx-screen`),
   and text a component only passes to Lucius as a prompt it must parse.
   Mark a deliberate literal with `// i18n-ignore`.
5. Tests run in English, so a test that finds text by its English words keeps working.

### Text the server builds

Some sentences are built on the server: the Investments brief, Dashboard panels, budget and
outlook verdicts. The server still returns the English (Lucius and MCP read it), and beside it
an `i18n` object holding the catalog key and its values, made with
`backend.core.ui_text.ui_msg("area.x.y", name=…, count=…)` — a value may itself be a `ui_msg`.
The screen shows it with `const ts = useTServer(); ts(item.narrative, item.i18n?.narrative)`,
which falls back to the English when this client does not know the key.
**Errors** work the same way. Raise the domain error with its interface text,
`raise NotFoundError("Account not found", ui=ui_msg("accounts.error.accountNotFound"))`, or in a
router `raise ui_error(404, "Account not found", ui_msg(...))` (`backend/api/error_i18n.py`).
The response gains `detail_i18n` beside `detail`, and `authFetch` swaps `detail` for the
translation, so a screen that shows `detail` needs no change. Keep the English catalog value
identical to the server's English, unless the server's English is written for Lucius (a tool
hint, an internal field name, an id): then the catalog English is the shorter screen wording. A router that words its own `detail` instead of passing the
domain error's message on gets no translation. Any exception with a `ui` attribute counts (the import
parsers' `ImportError_` carries one), and a refusal whose `detail` is a structured object (a delete
that returns its evidence) puts the key beside its `message` as `message_i18n`.
A service that reports a refusal as a result (`{"error": …}`, so Lucius reads it) adds
`"error_ui": ui_msg(...)` beside it, and the router raises `result_error(status, result)`
(`backend/api/result_error.py`); tool results drop `error_ui` before the model sees them.
`tests/test_ui_text_keys.py` fails when a `ui_msg` key is missing from any language. Text a
model writes (Lucius, Intel stories) and the user's own data are not translated.

Amounts and dates are formatted by `utils/format.ts`, which follows the **Currency & format**
setting, not the interface language. Decision record:
[`docs/adr/2026-12-02-the-interface-language-is-a-per-device-choice-over-flat-locale-files.md`](adr/2026-12-02-the-interface-language-is-a-per-device-choice-over-flat-locale-files.md).
