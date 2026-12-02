// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import en from './locales/en.json'
import {
  LOCALES,
  LOCALE_STORAGE_KEY,
  browserLocale,
  formatMessage,
  getLocale,
  initLocale,
  setLocalePreference,
  t,
  translate,
  type Locale,
} from '.'

// Argument names only: plural CATEGORIES legitimately differ by language (vi has only `other`).
const placeholders = (s: string) =>
  [...new Set([...s.matchAll(/\{(\w+)(?:\}|,\s*plural,)/g)].map((m) => m[1]))].sort()

describe('locale catalogs', () => {
  const others = (Object.keys(LOCALES) as Locale[]).filter((l) => l !== 'en')

  it.each(others)('%s has no key English does not', (code) => {
    const extra = Object.keys(LOCALES[code].messages).filter((k) => !(k in en))
    expect(extra).toEqual([])
  })

  it.each(others)('%s keeps every placeholder of the English message', (code) => {
    for (const [key, msg] of Object.entries(LOCALES[code].messages)) {
      expect(placeholders(msg as string), `${code}:${key}`).toEqual(
        placeholders(en[key as keyof typeof en]),
      )
    }
  })

  it.each(others)('%s translates no message to an empty string', (code) => {
    const blank = Object.entries(LOCALES[code].messages).filter(([, v]) => !String(v).trim())
    expect(blank).toEqual([])
  })
})

describe('plural messages', () => {
  const msg = '{count, plural, =0 {no positions} one {# position} other {# positions}} in {account}'

  it('picks by the locale plural rules, an exact match first', () => {
    expect(formatMessage('en', msg, { count: 0, account: 'ACME' })).toBe('no positions in ACME')
    expect(formatMessage('en', msg, { count: 1, account: 'ACME' })).toBe('1 position in ACME')
    expect(formatMessage('en', msg, { count: 3, account: 'ACME' })).toBe('3 positions in ACME')
  })

  it('uses `other` when a language has no other category (Vietnamese)', () => {
    expect(formatMessage('vi', '{n, plural, other {# vị thế}}', { n: 1 })).toBe('1 vị thế')
  })

  it('German one/other', () => {
    const de = '{n, plural, one {# Position} other {# Positionen}}'
    expect(formatMessage('de', de, { n: 1 })).toBe('1 Position')
    expect(formatMessage('de', de, { n: 3 })).toBe('3 Positionen')
  })

  it('leaves a plural without its number as written', () => {
    expect(formatMessage('en', '{n, plural, other {# x}}', {})).toBe('{n, plural, other {# x}}')
  })

  it.each(Object.keys(LOCALES) as Locale[])('every %s plural has an `other` form', (code) => {
    for (const [key, raw] of Object.entries({
      ...LOCALES[code].messages,
      ...(code === 'en' ? en : {}),
    })) {
      for (const m of String(raw).matchAll(/\{\w+,\s*plural,/g)) {
        expect(String(raw).slice(m.index), `${code}:${key}`).toMatch(/other\s*\{/)
      }
    }
  })
})

describe('translate', () => {
  it('fills placeholders', () => {
    expect(translate('en', 'nav.loading', { tab: 'Plan' })).toBe('Loading Plan…')
    expect(translate('de', 'appearance.saveFailed', { status: 500 })).toContain('500')
  })

  it('leaves an unknown placeholder visible rather than blank', () => {
    expect(translate('en', 'nav.loading', {})).toBe('Loading {tab}…')
  })

  it('falls back to English for a key a locale has not translated', () => {
    const de = LOCALES.de.messages as Record<string, string>
    const saved = de['nav.plan']
    delete de['nav.plan']
    try {
      expect(translate('de', 'nav.plan')).toBe('Plan')
    } finally {
      de['nav.plan'] = saved as string
    }
  })
})

describe('locale preference', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
    setLocalePreference('system')
  })

  it('defaults from the browser languages, matching on the base tag', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'de-AT', 'en'])
    expect(browserLocale()).toBe('de')
  })

  it('falls back to English when no browser language is shipped', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR'])
    expect(browserLocale()).toBe('en')
  })

  it('an explicit choice wins, persists per device and stamps <html lang>', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE'])
    initLocale()
    setLocalePreference('vi')
    expect(getLocale()).toBe('vi')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('vi')
    expect(document.documentElement.lang).toBe('vi')
    expect(t('nav.settings')).toBe('Cài đặt')
    setLocalePreference('system')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
    expect(getLocale()).toBe('de')
  })

  it('ignores a stored value that is not a shipped locale', () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'xx')
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    initLocale()
    expect(getLocale()).toBe('en')
  })
})
