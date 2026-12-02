// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import en from './locales/en.json'
import {
  LOCALES,
  LOCALE_STORAGE_KEY,
  browserLocale,
  getLocale,
  initLocale,
  setLocalePreference,
  t,
  translate,
  type Locale,
} from '.'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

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
