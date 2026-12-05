import { useEffect, useRef, useState } from 'react'
import { authFetch } from '../../api/client'
import { PROFILE_KEY, fetchJson } from '../../hooks/serverState'
import { fetchCachedQuery } from '../../state/queryCache'
import { fDateTime } from '../../utils/format'
import { BRIEFING_REGENERATE_EVENT } from './briefingFocus'
import { Settings, RefreshCw, ChevronDown, ChevronUp } from '../../ui/icons'
import { useT, useTServer, type ServerMessage } from '../../i18n'

interface BriefingData {
  note: string
  actions: string[]
  chat_suggestion: string
  generated_at: string
  is_cached: boolean
  // True when the backend generated a failure placeholder (AI unreachable / unparseable
  // reply). The `note` then carries a user-facing reason; render it as an error, not content.
  error?: boolean
  i18n?: { note?: ServerMessage }
}

interface BriefingPrefs {
  holdings_news: boolean
  fx: boolean
  spending: boolean
  accounts: boolean
  upcoming_actions: boolean
  custom_focus: string
}

const DEFAULT_PREFS: BriefingPrefs = {
  holdings_news: true,
  fx: true,
  spending: true,
  accounts: true,
  upcoming_actions: true,
  custom_focus: '',
}

const SECTION_TOGGLES: { key: keyof BriefingPrefs; labelKey: string; hintKey: string }[] = [
  {
    key: 'holdings_news',
    labelKey: 'shared.briefing.section.holdingsNews',
    hintKey: 'shared.briefing.section.holdingsNewsHint',
  },
  {
    key: 'spending',
    labelKey: 'shared.briefing.section.spending',
    hintKey: 'shared.briefing.section.spendingHint',
  },
  {
    key: 'accounts',
    labelKey: 'shared.briefing.section.accounts',
    hintKey: 'shared.briefing.section.accountsHint',
  },
  { key: 'fx', labelKey: 'shared.briefing.section.fx', hintKey: 'shared.briefing.section.fxHint' },
  {
    key: 'upcoming_actions',
    labelKey: 'shared.briefing.section.upcoming',
    hintKey: 'shared.briefing.section.upcomingHint',
  },
]

interface Props {
  onChatSuggest?: (text: string) => void
  /** Embed inside a shell (Overview's WidgetShell) that already renders this
   * widget's own (possibly renamed) title: suppresses the ENTIRE internal
   * header row (Lucius label, date stamp, settings/refresh/collapse
   * buttons) and the card's own decorative border/background/accent-stripe,
   * so the design shows exactly ONE header + plain flowing content, not two
   * stacked header-looking bars. The settings/refresh controls this removes
   * have no other home yet when embedded — a real, accepted gap, not
   * silently dropped functionality nobody can reach any other way (the
   * underlying data still auto-refreshes on its own schedule). */
  hideTitle?: boolean
}

export function WealthBriefing({ onChatSuggest, hideTitle }: Props) {
  const t = useT()
  const ts = useTServer()
  const [data, setData] = useState<BriefingData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const [prefs, setPrefs] = useState<BriefingPrefs>(DEFAULT_PREFS)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const settingsRef = useRef<HTMLDivElement>(null)

  const fetchBriefing = async (forceRefresh = false, quiet = false) => {
    if (forceRefresh) setRefreshing(true)
    else if (!quiet) setLoading(true)
    setError(null)
    try {
      const res = await authFetch(forceRefresh ? '/api/briefing?refresh=true' : '/api/briefing')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json: BriefingData = await res.json()
      // A generated failure (AI unreachable / unparseable reply) comes back 200 with
      // error:true and a reason in `note` — surface it via the error state (with retry)
      // rather than rendering it as briefing content.
      if (json.error) {
        // Behind a note already on screen, a failed rewrite keeps that note.
        if (quiet) return
        setError(ts(json.note, json.i18n?.note) || t('shared.briefing.generateError'))
        setData(null)
      } else {
        setData(json)
      }
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : t('shared.briefing.loadError'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const fetchPrefs = async () => {
    try {
      const p = await fetchCachedQuery<Record<string, unknown>>(PROFILE_KEY, () =>
        fetchJson<Record<string, unknown>>(PROFILE_KEY),
      ).catch(() => null)
      if (!p) return
      if (p.briefing_preferences) setPrefs({ ...DEFAULT_PREFS, ...p.briefing_preferences })
    } catch {
      /* keep defaults */
    }
  }

  // One endpoint: `wait=false` answers at once with the saved note. If the server is checking
  // it against the book behind that answer (`checking`), the card asks again and joins that
  // same check, swapping in a rewrite only if the book changed.
  const openBriefing = async () => {
    try {
      const res = await authFetch('/api/briefing?wait=false')
      if (res.ok) {
        const quick: BriefingData & { checking?: boolean } = await res.json()
        if (quick.note && !quick.error) {
          setData(quick)
          setLoading(false)
          if (quick.checking) await fetchBriefing(false, true)
          return
        }
      }
    } catch {
      /* fall through to the full load */
    }
    await fetchBriefing()
  }

  useEffect(() => {
    void openBriefing()
    fetchPrefs()
    // The widget editor saved a new standing instruction: rewrite the note with it.
    const regenerate = () => {
      void fetchBriefing(true)
      void fetchPrefs()
    }
    window.addEventListener(BRIEFING_REGENERATE_EVENT, regenerate)
    return () => window.removeEventListener(BRIEFING_REGENERATE_EVENT, regenerate)
    // Once, on open: the loaders read only setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Close the settings popover on outside click
  useEffect(() => {
    if (!settingsOpen) return
    const onClick = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [settingsOpen])

  const savePrefs = async (next: BriefingPrefs) => {
    setPrefs(next) // optimistic
    setSaving(true)
    try {
      await authFetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ briefing_preferences: next }),
      })
      // Preferences changed → regenerate the note so it reflects the new sections
      await fetchBriefing(true)
    } catch {
      setError(t('shared.briefing.savePrefsError'))
    } finally {
      setSaving(false)
    }
  }

  const toggleSection = (key: keyof BriefingPrefs) => savePrefs({ ...prefs, [key]: !prefs[key] })

  const paragraphs = data?.note
    ? data.note
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
    : []

  return (
    <div className={`briefing-card${hideTitle ? ' briefing-card--embedded' : ''}`}>
      {!hideTitle && (
        <div className="briefing-header">
          <div className="briefing-header-left" onClick={() => setCollapsed((c) => !c)}>
            {/* i18n-ignore — product name */}
            <span className="briefing-label">Lucius</span>
            {data && <span className="briefing-date">{fDateTime(data.generated_at)}</span>}
          </div>
          <div className="briefing-header-right">
            <div className="briefing-settings-wrap" ref={settingsRef}>
              <button
                className={`briefing-settings-btn${settingsOpen ? ' active' : ''}`}
                onClick={() => setSettingsOpen((o) => !o)}
                title={t('shared.briefing.customise')}
                aria-label={t('shared.briefing.customise')}
              >
                <Settings size={14} aria-hidden="true" />
              </button>
              {settingsOpen && (
                <div className="briefing-settings-pop">
                  <div className="briefing-settings-title">{t('shared.briefing.whatCovers')}</div>
                  <div className="briefing-settings-list">
                    {SECTION_TOGGLES.map(({ key, labelKey, hintKey }) => (
                      <label className="briefing-toggle" key={key}>
                        <input
                          type="checkbox"
                          checked={Boolean(prefs[key])}
                          onChange={() => toggleSection(key)}
                          disabled={saving}
                        />
                        <span className="briefing-toggle-text">
                          <span className="briefing-toggle-label">{t(labelKey)}</span>
                          <span className="briefing-toggle-hint">{t(hintKey)}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="briefing-settings-title">{t('shared.briefing.focusTitle')}</div>
                  <textarea
                    className="briefing-focus-input"
                    placeholder={t('shared.briefing.focusPlaceholder')}
                    value={prefs.custom_focus}
                    onChange={(e) => setPrefs({ ...prefs, custom_focus: e.target.value })}
                    onBlur={() => savePrefs(prefs)}
                    rows={3}
                  />
                  <div className="briefing-settings-foot">
                    {saving
                      ? t('shared.briefing.savingRegenerating')
                      : t('shared.briefing.changesRegenerate')}
                  </div>
                </div>
              )}
            </div>
            <button
              className="briefing-refresh-btn"
              onClick={() => fetchBriefing(true)}
              disabled={refreshing || loading}
              aria-label={refreshing ? undefined : t('shared.briefing.refresh')}
            >
              {refreshing ? (
                t('shared.briefing.generating')
              ) : (
                <RefreshCw size={14} aria-hidden="true" />
              )}
            </button>
            <button
              className="briefing-collapse-btn"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? t('shared.briefing.expand') : t('shared.briefing.collapse')}
              aria-expanded={!collapsed}
            >
              {collapsed ? (
                <ChevronDown size={14} aria-hidden="true" />
              ) : (
                <ChevronUp size={14} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      )}

      {!collapsed && (
        <div className="briefing-body">
          {loading && (
            <div className="briefing-loading">
              <div className="briefing-skeleton" style={{ width: '95%' }} />
              <div className="briefing-skeleton" style={{ width: '88%' }} />
              <div className="briefing-skeleton" style={{ width: '92%' }} />
              <div className="briefing-skeleton" style={{ width: '76%' }} />
              <p className="briefing-loading-label">{t('shared.briefing.searching')}</p>
            </div>
          )}

          {error && !loading && (
            <p className="briefing-error">
              {error} •{' '}
              <button onClick={() => fetchBriefing()}>{t('shared.briefing.retry')}</button>
            </p>
          )}

          {data && !loading && (
            <>
              <div className="briefing-note">
                {paragraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>

              {((data.actions?.length ?? 0) > 0 || data.chat_suggestion) && (
                <div className="briefing-chips">
                  {data.actions?.map((a, i) => (
                    <button
                      key={`a${i}`}
                      className="briefing-chip"
                      onClick={() =>
                        onChatSuggest?.(
                          t('shared.briefing.helpPrompt', { note: data.note, action: a }),
                        )
                      }
                      title={t('shared.briefing.askHelp')}
                    >
                      {a}
                    </button>
                  ))}
                  {data.chat_suggestion && (
                    <button
                      className="briefing-chip"
                      onClick={() => onChatSuggest?.(`${data.note}\n\n${data.chat_suggestion}`)}
                    >
                      {data.chat_suggestion}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
