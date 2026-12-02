import { useCallback, useSyncExternalStore } from 'react'
import en from './locales/en.json'
import de from './locales/de.json'
import vi from './locales/vi.json'

// The interface language. English is the SOURCE: every key exists in en.json, and a key a
// translation has not reached yet falls back to it, so a partial locale ships safely.
// Per-DEVICE (localStorage), like the theme: each person picks the language on the device
// they use. Number, date and currency formatting are a separate preference (utils/format.ts)
// and do not follow this. ADR 2026-12-02-the-interface-language-is-a-per-device-choice-over-flat-locale-files.

export type MessageKey = keyof typeof en
type Catalog = Partial<Record<MessageKey, string>>

export const LOCALES = {
  en: { name: 'English', messages: en as Catalog },
  de: { name: 'Deutsch', messages: de as Catalog },
  vi: { name: 'Tiếng Việt', messages: vi as Catalog },
} as const

export type Locale = keyof typeof LOCALES
export type LocalePreference = Locale | 'system'

export const LOCALE_STORAGE_KEY = 'onw-locale'

const listeners = new Set<() => void>()

function isLocale(v: string | null | undefined): v is Locale {
  return !!v && Object.prototype.hasOwnProperty.call(LOCALES, v)
}

export function getLocalePreference(): LocalePreference {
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

export function setLocalePreference(pref: LocalePreference): void {
  try {
    if (pref === 'system') localStorage.removeItem(LOCALE_STORAGE_KEY)
    else localStorage.setItem(LOCALE_STORAGE_KEY, pref)
  } catch {
    // Private-mode storage failure: the language still applies for this page load.
  }
  apply()
}

/** Boot-time wiring: stamp <html lang> and follow a browser language change while 'system'. */
export function initLocale(): void {
  apply()
  if (typeof window !== 'undefined') window.addEventListener('languagechange', apply)
}

export function getLocale(): Locale {
  return current
}

export type MessageVars = Record<string, string | number>

/** Translate `key` in `locale`. `{name}` placeholders are filled from `vars`; an unknown
 *  placeholder is left as written so a typo is visible, never silently blank. */
export function translate(locale: Locale, key: MessageKey, vars?: MessageVars): string {
  const msg = LOCALES[locale].messages[key] ?? (en as Catalog)[key] ?? key
  if (!vars) return msg
  return msg.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole,
  )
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
  setPreference: (p: LocalePreference) => void
} {
  const preference = useSyncExternalStore(subscribe, getLocalePreference, getLocalePreference)
  return { preference, setPreference: setLocalePreference }
}

export type TFunction = (key: MessageKey, vars?: MessageVars) => string

export function useT(): TFunction {
  const locale = useLocale()
  return useCallback((key, vars) => translate(locale, key, vars), [locale])
}
