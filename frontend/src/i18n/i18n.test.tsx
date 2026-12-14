// @vitest-environment jsdom
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CATALOG_FILES,
  LOCALES,
  LOCALE_STORAGE_KEY,
  browserLocale,
  formatMessage,
  getLocale,
  initLocale,
  setLocalePreference,
  t,
  translate,
  translateServer,
  type Locale,
} from '.'
import { Trans } from './Trans'

const en = LOCALES.en.messages

// Argument and tag names only: plural CATEGORIES legitimately differ by language (vi has only
// `other`), but `{name}`, `{n, plural, …}` and `<link>…</link>` must survive translation.
const placeholders = (s: string) =>
  [
    ...new Set([
      ...[...s.matchAll(/\{(\w+)(?:\}|,\s*plural,)/g)].map((m) => `{${m[1]}}`),
      ...[...s.matchAll(/<(\w+)>/g)].map((m) => `<${m[1]}>`),
    ]),
  ].sort()

const area = (path: string) => path.replace(/^.*\/(\w[\w-]*)\.json$/, '$1')

describe('locale catalogs', () => {
  const others = (Object.keys(LOCALES) as Locale[]).filter((l) => l !== 'en')

  it.each(others)('%s has the same area files as English', (code) => {
    expect(Object.keys(CATALOG_FILES[code]).map(area).sort()).toEqual(
      Object.keys(CATALOG_FILES.en).map(area).sort(),
    )
  })

  it.each(others)('%s translates every English key (complete, not partial)', (code) => {
    const missing = Object.keys(en).filter((k) => !(k in LOCALES[code].messages))
    expect(missing).toEqual([])
  })

  it.each(others)('%s has no key English does not', (code) => {
    const extra = Object.keys(LOCALES[code].messages).filter((k) => !(k in en))
    expect(extra).toEqual([])
  })

  it.each(Object.keys(LOCALES) as Locale[])('%s: an area file holds only its own keys', (code) => {
    const wrong: string[] = []
    for (const [path, cat] of Object.entries(CATALOG_FILES[code])) {
      const a = area(path)
      if (a === 'shell') continue // nav.*, theme.*, language.*: the app frame
      for (const k of Object.keys(cat)) if (!k.startsWith(`${a}.`)) wrong.push(`${a}: ${k}`)
    }
    expect(wrong).toEqual([])
  })

  it.each(Object.keys(LOCALES) as Locale[])('%s: no key is defined in two area files', (code) => {
    const seen = new Map<string, string>()
    const dupes: string[] = []
    for (const [path, cat] of Object.entries(CATALOG_FILES[code])) {
      for (const k of Object.keys(cat)) {
        if (seen.has(k)) dupes.push(`${k} (${seen.get(k)}, ${area(path)})`)
        seen.set(k, area(path))
      }
    }
    expect(dupes).toEqual([])
  })

  it.each(others)('%s keeps every placeholder and tag of the English message', (code) => {
    const diff: string[] = []
    for (const [key, msg] of Object.entries(LOCALES[code].messages)) {
      const want = en[key]
      if (want !== undefined && placeholders(msg).join() !== placeholders(want).join()) {
        diff.push(`${key}: ${placeholders(msg).join()} ≠ ${placeholders(want).join()}`)
      }
    }
    expect(diff).toEqual([])
  })

  it.each(Object.keys(LOCALES) as Locale[])(
    '%s translates no message to an empty string',
    (code) => {
      const blank = Object.entries(LOCALES[code].messages).filter(([, v]) => !String(v).trim())
      expect(blank).toEqual([])
    },
  )

  it('every literal key the code uses exists in English', () => {
    const src = join(process.cwd(), 'src') // vitest runs from frontend/
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) {
          if (name !== 'node_modules') walk(p)
        } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(p)
      }
    }
    walk(src)
    // Literal keys: t('area.x'), tr('area.x'), <Trans k="area.x">, and a key held in data
    // (`labelKey: 'area.x'`, any `…Key:` property) — under a known area prefix.
    const prefixes = new Set(Object.keys(en).map((k) => k.split('.')[0]))
    const KEY = String.raw`['"]([a-z][\w-]*(?:\.[\w-]+)+)['"]`
    const patterns = [
      new RegExp(String.raw`\b(?:t|tr)\(\s*` + KEY, 'g'),
      new RegExp(String.raw`\bk=` + KEY, 'g'),
      new RegExp(String.raw`\b\w*Key:\s*` + KEY, 'g'),
    ]
    const missing: string[] = []
    for (const f of files) {
      const text = readFileSync(f, 'utf8')
      for (const re of patterns) {
        for (const m of text.matchAll(re)) {
          const k = m[1] as string
          if (prefixes.has(k.split('.')[0]) && !(k in en)) {
            missing.push(`${f.slice(src.length + 1)}: ${k}`)
          }
        }
      }
    }
    expect(missing).toEqual([])
  })
})

describe('Trans', () => {
  afterEach(cleanup)

  it('renders tags and node placeholders inside a translated sentence', () => {
    // An unknown key renders as written, so the message itself can stand in for one here.
    const { container } = render(
      <Trans
        k="Read <link>the guide</link>, {n, plural, one {# item} other {# items}}, {who}"
        values={{ link: (c) => <a href="/x">{c}</a>, n: 2, who: <b>Ann</b> }}
      />,
    )
    expect(container.innerHTML).toBe('Read <a href="/x">the guide</a>, 2 items, <b>Ann</b>')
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
    expect(translate('de', 'settings.appearance.saveFailed', { status: 500 })).toContain('500')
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
  afterEach(async () => {
    localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    await initLocale()
  })

  it('moves the old language into desktop settings and removes the original', async () => {
    let saved: string | undefined
    const save = vi.fn(async (value: string) => {
      saved = value
    })
    vi.stubGlobal('onwDesktopClient', {
      getLocalePreference: async () => saved,
      setLocalePreference: save,
    })
    localStorage.setItem(LOCALE_STORAGE_KEY, 'ru')
    await initLocale()
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
    await initLocale()
    expect(getLocale()).toBe('ru')
    expect(save).toHaveBeenCalledExactlyOnceWith('ru')
  })

  it.each([
    ['system', 'en'],
    ['de', 'de'],
    ['read error', 'ru'],
  ])(
    'does not import the old language over a desktop choice or failed read (%s)',
    async (stored, expected) => {
      const save = vi.fn()
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
      vi.stubGlobal('onwDesktopClient', {
        getLocalePreference: async () => {
          if (stored === 'read error') throw new Error('Unavailable')
          return stored
        },
        setLocalePreference: save,
      })
      localStorage.setItem(LOCALE_STORAGE_KEY, 'ru')
      await initLocale()
      expect(getLocale()).toBe(expected)
      expect(save).not.toHaveBeenCalled()
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe(stored === 'read error' ? 'ru' : null)
    },
  )

  it('keeps the old language until a desktop write succeeds', async () => {
    const save = vi.fn(async () => {}).mockRejectedValueOnce(new Error('Unavailable'))
    vi.stubGlobal('onwDesktopClient', {
      getLocalePreference: async () => undefined,
      setLocalePreference: save,
    })
    localStorage.setItem(LOCALE_STORAGE_KEY, 'ru')
    await initLocale()
    expect(getLocale()).toBe('ru')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ru')

    await setLocalePreference('de')
    expect(save).toHaveBeenLastCalledWith('de')
    expect(getLocale()).toBe('de')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull()
  })

  it('defaults from the browser languages, matching on the base tag', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'de-AT', 'en'])
    expect(browserLocale()).toBe('de')
  })

  it('matches any Spanish browser tag to the shipped Spanish', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-MX', 'en'])
    expect(browserLocale()).toBe('es')
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-419'])
    expect(browserLocale()).toBe('es')
  })

  it('matches any Chinese browser tag to the shipped Chinese', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN', 'en'])
    expect(browserLocale()).toBe('zh')
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-Hant-TW'])
    expect(browserLocale()).toBe('zh')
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

describe('translateServer', () => {
  it('rebuilds a server sentence from its key, translating nested parts', () => {
    const msg = {
      key: 'investments.signal.rebalance.text.above',
      vars: { count: 2, drift: '6.0', subject: { key: 'investments.signal.rebalance.class.bond' } },
    }
    expect(translateServer('en', 'server text', msg)).toBe(
      '2 asset classes off target. Bonds: 6.0 percentage points above your target. Review your target mix.',
    )
    expect(translateServer('de', 'server text', msg)).toContain('Anleihen')
  })

  it('falls back to the server English without a message or for a key this client lacks', () => {
    expect(translateServer('de', 'Server says hi', undefined)).toBe('Server says hi')
    expect(translateServer('de', 'Server says hi', { key: 'investments.nope.unknown' })).toBe(
      'Server says hi',
    )
  })
})
