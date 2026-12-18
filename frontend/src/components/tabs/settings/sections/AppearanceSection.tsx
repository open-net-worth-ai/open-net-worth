// Settings → Appearance. Ported from the AppearanceSection in
// design_handoffs/settings_handoff/prototype/redesign/settings.jsx.
//
// No Save button: text commits on blur (or Enter), swatches on click. The subtitle is doing
// real work — this is INSTANCE config, not part of your profile, so it applies to everyone
// using the instance.
import { useEffect, useState } from 'react'
import { authFetch } from '../../../../api/client'
import { setCompanyLogos, useCompanyLogos } from '../../../../api/companyLogos'
import {
  getTickerEnabled,
  getTickerMarketAlways,
  setTickerEnabled,
  setTickerMarketAlways,
} from '../../../../tickerPref'
import { setCachedQueryData, useCachedFetchState } from '../../../../state/queryCache'
import { Field, Panel, Select, Toggle, useSectionBusy } from '../ds'
import type { SectionProps } from '../ds'
import { THEME_OPTIONS, useTheme, type ThemePreference } from '../../../../theme'
import {
  LOCALES,
  useLocalePreference,
  useT,
  type Locale,
  type LocalePreference,
  type MessageKey,
} from '../../../../i18n'

interface AppConfig {
  app_name?: string
  accent_color?: string
  logo_url?: string
}

const SWATCHES = ['#3b86dd', '#34b08a', '#9a7fd0', '#e0a032']

/** Apply immediately so the operator sees the change without a reload — the ThemeProvider
 *  reads /api/config only at boot. */
function applyLive(c: AppConfig) {
  if (c.accent_color) document.documentElement.style.setProperty('--accent', c.accent_color)
  else document.documentElement.style.removeProperty('--accent')
  if (c.app_name) document.title = c.app_name
}

export function AppearanceSection({ toast }: SectionProps) {
  const t = useT()
  const { preference, setPreference } = useTheme()
  const language = useLocalePreference()
  const [tickerOn, setTickerOn] = useState(getTickerEnabled)
  const [marketAlways, setMarketAlways] = useState(getTickerMarketAlways)
  const companyLogos = useCompanyLogos()
  const { data, initialLoading, refresh } = useCachedFetchState<AppConfig>(
    '/api/config',
    async () => {
      const r = await authFetch('/api/config')
      if (!r.ok) throw new Error(String(r.status))
      return r.json()
    },
    { staleTime: 0 },
  )
  useSectionBusy(initialLoading && !data)
  const [accent, setAccent] = useState(data?.accent_color || '')

  useEffect(() => {
    if (data) setAccent(data.accent_color || '')
  }, [data])

  async function save(patch: AppConfig, message: string) {
    const previousAccent = data?.accent_color || ''
    try {
      const res = await authFetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // ONLY the changed field. Re-asserting the others from a possibly-stale closure
        // means typing an app name and then clicking a swatch reverts the name.
        body: JSON.stringify(patch),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null
        toast(body?.detail || t('settings.appearance.saveFailed', { status: res.status }))
        // The swatch was selected optimistically; put it back rather than showing a
        // selection the server never accepted.
        if (patch.accent_color !== undefined) setAccent(previousAccent)
        void refresh()
        return
      }
      const c = (await res.json()) as AppConfig
      setCachedQueryData('/api/config', c)
      applyLive(c)
      toast(message)
    } catch {
      toast(t('settings.appearance.unreachable'))
      if (patch.accent_color !== undefined) setAccent(previousAccent)
      void refresh()
    }
  }

  async function saveCompanyLogos(on: boolean) {
    try {
      await setCompanyLogos(on)
    } catch {
      toast(t('settings.appearance.unreachable'))
    }
  }

  // Committing per keystroke would toast per keystroke; defaultValue is re-baselined on
  // commit so re-blurring an unchanged field is silent.
  const commit =
    (key: 'app_name' | 'logo_url', done: MessageKey) => (e: React.FocusEvent<HTMLInputElement>) => {
      const next = e.target.value
      if (next === e.target.defaultValue) return
      e.target.defaultValue = next
      void save({ [key]: next.trim() }, t(done))
    }

  return (
    <>
      {/* Theme was DROPPED by the Settings port — it lived in AppearanceSettings.tsx, which the
          new sections replaced but never re-implemented, and nothing renders that file now.
          First, because it is what people open this section for; and unlike the brand fields
          below it is a per-DEVICE preference (localStorage, instant, no Save). */}
      <Panel title={t('settings.appearance.theme.title')} sub={t('settings.appearance.theme.sub')}>
        <div className="rd-formgrid">
          <Field label={t('settings.appearance.colorScheme')}>
            <Select
              value={preference}
              onChange={(e) => setPreference(e.target.value as ThemePreference)}
              aria-label={t('settings.appearance.colorScheme')}
            >
              {THEME_OPTIONS.map(({ value }) => (
                <option key={value} value={value}>
                  {t(`theme.${value}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={t('settings.appearance.language')}
            help={t('settings.appearance.language.help')}
          >
            <Select
              value={language.preference}
              onChange={(e) => {
                void language
                  .setPreference(e.target.value as LocalePreference)
                  .catch(() => toast(t('settings.desktop.saveFailed')))
              }}
              aria-label={t('settings.appearance.language')}
            >
              <option value="system">{t('language.system')}</option>
              {(Object.keys(LOCALES) as Locale[]).map((code) => (
                <option key={code} value={code} lang={code}>
                  {LOCALES[code].name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={t('settings.appearance.ticker')}
            help={t('settings.appearance.ticker.help')}
          >
            <Toggle
              on={tickerOn}
              onChange={(v) => {
                setTickerEnabled(v)
                setTickerOn(v)
              }}
              label={t('settings.appearance.ticker')}
            />
          </Field>
          <Field
            label={t('settings.appearance.marketAlways')}
            help={t('settings.appearance.marketAlways.help')}
          >
            <Toggle
              on={marketAlways}
              onChange={(v) => {
                setTickerMarketAlways(v)
                setMarketAlways(v)
              }}
              label={t('settings.appearance.marketAlways')}
            />
          </Field>
        </div>
      </Panel>
      <Panel title={t('settings.appearance.brand.title')} sub={t('settings.appearance.brand.sub')}>
        <div className="rd-formgrid">
          <Field
            label={t('settings.appearance.appName')}
            help={t('settings.appearance.appName.help')}
          >
            <input
              className="rd-input"
              key={'name-' + (data?.app_name ?? '')}
              defaultValue={data?.app_name ?? ''}
              onBlur={commit('app_name', 'settings.appearance.appName.updated')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </Field>
          <Field
            label={t('settings.appearance.logoUrl')}
            help={t('settings.appearance.logoUrl.help')}
          >
            <input
              className="rd-input"
              placeholder="https://…/logo.svg"
              key={'logo-' + (data?.logo_url ?? '')}
              defaultValue={data?.logo_url ?? ''}
              onBlur={commit('logo_url', 'settings.appearance.logo.updated')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </Field>
          <Field
            label={t('settings.appearance.accent')}
            help={t('settings.appearance.accent.help')}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              {SWATCHES.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => {
                    setAccent(c)
                    void save({ accent_color: c }, t('settings.appearance.accent.updated'))
                  }}
                  aria-label={t('settings.appearance.accent.swatch', { color: c })}
                  aria-pressed={accent === c}
                  style={{
                    width: 26,
                    height: 26,
                    padding: 0,
                    flex: 'none',
                    boxSizing: 'border-box',
                    borderRadius: '50%',
                    background: c,
                    cursor: 'pointer',
                    border: 'none',
                    boxShadow:
                      accent === c ? '0 0 0 2px var(--surface), 0 0 0 4px var(--ink)' : 'none',
                  }}
                />
              ))}
            </div>
          </Field>
          <Field
            label={t('settings.appearance.companyLogos')}
            help={t('settings.appearance.companyLogos.help')}
          >
            <Toggle
              on={companyLogos ?? true}
              onChange={(v) => void saveCompanyLogos(v)}
              label={t('settings.appearance.companyLogos')}
            />
          </Field>
        </div>
      </Panel>
    </>
  )
}
