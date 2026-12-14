import { useCallback, useSyncExternalStore } from 'react'

// The interface language. English is the SOURCE: every key exists in locales/en/, and a key a
// translation has not reached yet falls back to it per key.
// Each language is a folder of one flat JSON file per AREA of the app (locales/<lang>/<area>.json,
// keys prefixed `<area>.`), merged here, so areas are translated and reviewed independently.
// Per-device: stored in the browser or in the desktop host's preferences.
// Number, date and currency formatting are a separate preference (utils/format.ts)
// and do not follow this. ADR 2026-12-02-the-interface-language-is-a-per-device-choice-over-flat-locale-files.
// That every key used in code exists, and every language covers every key, is enforced by
// i18n.test.ts and scripts/check-i18n.mjs (no inline interface text left in components).

export type MessageKey = string
export type Catalog = Record<string, string>

const merge = (mods: Record<string, Catalog>): Catalog => Object.assign({}, ...Object.values(mods))

/** Every area file of every language, by path — exposed for the catalog tests. */
export const CATALOG_FILES = {
  en: import.meta.glob<Catalog>('./locales/en/*.json', { eager: true, import: 'default' }),
  de: import.meta.glob<Catalog>('./locales/de/*.json', { eager: true, import: 'default' }),
  vi: import.meta.glob<Catalog>('./locales/vi/*.json', { eager: true, import: 'default' }),
  ru: import.meta.glob<Catalog>('./locales/ru/*.json', { eager: true, import: 'default' }),
  es: import.meta.glob<Catalog>('./locales/es/*.json', { eager: true, import: 'default' }),
  zh: import.meta.glob<Catalog>('./locales/zh/*.json', { eager: true, import: 'default' }),
}

const en = merge(CATALOG_FILES.en)

export const LOCALES = {
  en: { name: 'English', messages: en },
  de: { name: 'Deutsch', messages: merge(CATALOG_FILES.de) },
  vi: { name: 'Tiếng Việt', messages: merge(CATALOG_FILES.vi) },
  ru: { name: 'Русский', messages: merge(CATALOG_FILES.ru) },
  es: { name: 'Español', messages: merge(CATALOG_FILES.es) },
  zh: { name: '简体中文', messages: merge(CATALOG_FILES.zh) },
} as const

export type Locale = keyof typeof LOCALES
export type LocalePreference = Locale | 'system'

export const LOCALE_STORAGE_KEY = 'onw-locale'

const listeners = new Set<() => void>()
let desktopPreference: LocalePreference | undefined

function isLocale(v: string | null | undefined): v is Locale {
  return !!v && Object.prototype.hasOwnProperty.call(LOCALES, v)
}

export function getLocalePreference(): LocalePreference {
  if (desktopPreference !== undefined) return desktopPreference
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY)
    return isLocale(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

/** First browser language we ship ("de-AT" → de), else English. */
export function browserLocale(): Locale {
  const langs =
    typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])
  for (const tag of langs) {
    const base = tag?.toLowerCase().split('-')[0]
    if (isLocale(base)) return base
  }
  return 'en'
}

export function resolveLocale(pref: LocalePreference = getLocalePreference()): Locale {
  return pref === 'system' ? browserLocale() : pref
}

let current: Locale = resolveLocale()

function apply() {
  current = resolveLocale()
  if (typeof document !== 'undefined') document.documentElement.lang = current
  listeners.forEach((l) => l())
}

function acceptDesktopPreference(pref: LocalePreference) {
  desktopPreference = pref
  // Only discard the old choice once the desktop has confirmed a saved preference.
  try {
    localStorage.removeItem(LOCALE_STORAGE_KEY)
  } catch {
    // The desktop preference still works when browser storage is blocked.
  }
}

export async function setLocalePreference(pref: LocalePreference): Promise<void> {
  const save = globalThis.window?.onwDesktopClient?.setLocalePreference
  if (save) {
    await save(pref)
    acceptDesktopPreference(pref)
  } else {
    try {
      if (pref === 'system') localStorage.removeItem(LOCALE_STORAGE_KEY)
      else localStorage.setItem(LOCALE_STORAGE_KEY, pref)
    } catch {
      // Some browser privacy settings block access to local storage.
    }
  }
  apply()
}

/** Boot-time wiring: stamp <html lang> and follow a browser language change while 'system'. */
export async function initLocale(): Promise<void> {
  desktopPreference = undefined
  const bridge = globalThis.window?.onwDesktopClient
  if (bridge?.getLocalePreference) {
    try {
      const stored = await bridge.getLocalePreference()
      if (stored !== undefined) {
        acceptDesktopPreference(isLocale(stored) ? stored : 'system')
      } else {
        // A connection switch clears the storage used by older desktop clients.
        const previous = getLocalePreference()
        if (previous !== 'system' && bridge.setLocalePreference) {
          await bridge.setLocalePreference(previous)
          acceptDesktopPreference(previous)
        }
      }
    } catch {
      // Fall back to the current origin's storage if the desktop settings are unavailable.
    }
  }
  apply()
  if (typeof window !== 'undefined') window.addEventListener('languagechange', apply)
}

export function getLocale(): Locale {
  return current
}

export type MessageVars = Record<string, string | number | null | undefined>

const PLURAL_OPEN = /\{(\w+),\s*plural,/g

/** Index just past the `}` that closes the `{` at `open`, or -1 when unbalanced. */
function closingBrace(s: string, open: number): number {
  let depth = 0
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++
    else if (s[i] === '}' && --depth === 0) return i + 1
  }
  return -1
}

/** `one {# item} other {# items}` → { one: '# item', other: '# items' } */
function pluralOptions(body: string): Record<string, string> {
  const out: Record<string, string> = {}
  const selector = /\s*(=\d+|zero|one|two|few|many|other)\s*\{/y
  let i = 0
  while (i < body.length) {
    selector.lastIndex = i
    const m = selector.exec(body)
    if (!m) break
    const open = selector.lastIndex - 1
    const end = closingBrace(body, open)
    if (end < 0) break
    out[m[1] as string] = body.slice(open + 1, end - 1)
    i = end
  }
  return out
}

/** Fill a message. `{name}` takes `vars.name`; `{count, plural, one {# item} other {# items}}`
 *  (ICU's plural subset: `=N`, the CLDR categories, `#` for the number) picks by the
 *  locale's plural rules. An unknown placeholder is left as written so a typo is visible,
 *  never silently blank. */
export function formatMessage(locale: Locale, msg: string, vars?: MessageVars): string {
  if (!vars) return msg
  let out = ''
  let last = 0
  PLURAL_OPEN.lastIndex = 0
  for (let m = PLURAL_OPEN.exec(msg); m; m = PLURAL_OPEN.exec(msg)) {
    const end = closingBrace(msg, m.index)
    const value = Number(vars[m[1] as string])
    if (end < 0 || !Object.prototype.hasOwnProperty.call(vars, m[1] as string) || isNaN(value))
      continue
    const options = pluralOptions(msg.slice(PLURAL_OPEN.lastIndex, end - 1))
    const chosen =
      options[`=${value}`] ?? options[new Intl.PluralRules(locale).select(value)] ?? options.other
    out += msg.slice(last, m.index) + (chosen ?? '').replace(/#/g, String(value))
    last = end
    PLURAL_OPEN.lastIndex = end
  }
  out += msg.slice(last)
  return out.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name] ?? '') : whole,
  )
}

/** Translate `key` in `locale`, falling back to English per KEY (never per screen). */
export function translate(locale: Locale, key: MessageKey, vars?: MessageVars): string {
  const msg = LOCALES[locale].messages[key] ?? en[key] ?? key
  return formatMessage(locale, msg, vars)
}

/** A message the SERVER chose: its English `text` is always sent (Lucius, MCP and older
 *  clients read it), and beside it the catalog `key` plus `vars` that rebuild it in the
 *  interface language. A var may itself be a ServerMessage (an asset class, a direction), so a
 *  sentence's parts are translated too. */
export interface ServerMessage {
  key: MessageKey
  vars?: Record<string, string | number | null | undefined | ServerMessage>
}

function isServerMessage(v: unknown): v is ServerMessage {
  return !!v && typeof v === 'object' && typeof (v as ServerMessage).key === 'string'
}

/** Translate a server-chosen message. Falls back to the server's English `text` when there is
 *  no message or the catalog does not know its key (a newer server than this client). */
export function translateServer(
  locale: Locale,
  text: string | null | undefined,
  msg?: ServerMessage | null,
): string {
  if (!isServerMessage(msg) || !(msg.key in en)) return text ?? ''
  const vars: MessageVars = {}
  for (const [k, v] of Object.entries(msg.vars ?? {}))
    vars[k] = isServerMessage(v) ? translateServer(locale, '', v) : v
  return translate(locale, msg.key, vars)
}

export function tServer(text: string | null | undefined, msg?: ServerMessage | null): string {
  return translateServer(current, text, msg)
}

/** For non-React code. A component uses `useT()` so it re-renders on a language change. */
export function t(key: MessageKey, vars?: MessageVars): string {
  return translate(current, key, vars)
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, getLocale)
}

export function useLocalePreference(): {
  preference: LocalePreference
  setPreference: (p: LocalePreference) => Promise<void>
} {
  const preference = useSyncExternalStore(subscribe, getLocalePreference, getLocalePreference)
  return { preference, setPreference: setLocalePreference }
}

export type TFunction = (key: MessageKey, vars?: MessageVars) => string

export type TServerFunction = (
  text: string | null | undefined,
  msg?: ServerMessage | null,
) => string

/** `const ts = useTServer(); ts(signal.narrative, signal.i18n?.narrative)` */
export function useTServer(): TServerFunction {
  const locale = useLocale()
  return useCallback((text, msg) => translateServer(locale, text, msg), [locale])
}

export function useT(): TFunction {
  const locale = useLocale()
  return useCallback((key, vars) => translate(locale, key, vars), [locale])
}
