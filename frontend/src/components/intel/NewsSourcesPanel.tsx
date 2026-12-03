import { useCallback, useEffect, useState } from 'react'
import { useDataVersion } from '../../hooks/useDataVersion'
import { authFetch } from '../../api/client'
import { Button, EmptyState, ErrorState, Loading, Text } from '../ui'
import { ConfirmDialog } from './ConfirmDialog'
import type { ConfirmSpec } from './ConfirmDialog'
import { AddNewsSourceForm } from './AddNewsSourceForm'
import { NewsSourceRow } from './NewsSourceRow'
import type { NewsSource } from './NewsSourceRow'
import { useT, type MessageKey } from '../../i18n'

type LoadState = 'loading' | 'ready' | 'error'

// Exported so MonitorsWorkspace's "News sources" sub-view (the one real caller, embedded=true)
// renders the SAME subtitle text instead of a second hand-copied literal drifting from this one.
// A catalog KEY: translate it where it renders (`t(NEWS_SOURCES_SUBTITLE_KEY)`).
export const NEWS_SOURCES_SUBTITLE_KEY: MessageKey = 'intel.newsSources.subtitle'

const COL_COUNT = 6

function SectionDivider({ label }: { label: string }) {
  return (
    <tr>
      <td colSpan={COL_COUNT}>
        <Text as="div" size="xs" tone="muted" weight={600}>
          {label}
        </Text>
      </td>
    </tr>
  )
}

interface Props {
  /** True when a wrapping view (MonitorsWorkspace's
   * "News sources" settings sub-view) already renders the heading/subtitle — false renders
   * this panel's own, for standalone reuse. */
  embedded?: boolean
}

export function NewsSourcesPanel({ embedded = false }: Props) {
  const t = useT()
  const [sources, setSources] = useState<NewsSource[]>([])
  const [state, setState] = useState<LoadState>('loading')
  const [banner, setBanner] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmSpec | null>(null)

  const load = useCallback((quiet = false) => {
    if (!quiet) setState('loading')
    authFetch('/api/intel/sources')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        setSources(Array.isArray(d?.sources) ? d.sources : [])
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  // add/remove/enable_news_sources from Lucius (any surface) → refetch quietly.
  const sourcesV = useDataVersion('news_sources')
  useEffect(() => {
    load(sourcesV > 0)
  }, [load, sourcesV])

  async function patchRow(
    row: NewsSource,
    changes: { enabled?: boolean; cadence?: NewsSource['cadence'] },
  ) {
    // Revert ONLY this row on failure (functional update keyed by id) — a whole-array snapshot
    // would stomp a concurrent optimistic edit on a different row still in flight (review fix).
    setSources((cur) => cur.map((s) => (s.id === row.id ? { ...s, ...changes } : s)))
    setBanner(null)
    try {
      const res = await authFetch(`/api/intel/sources/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      })
      if (!res.ok) {
        setSources((cur) => cur.map((s) => (s.id === row.id ? row : s)))
        setBanner(t('intel.newsSources.updateFailed'))
        return
      }
      const updated: NewsSource = await res.json()
      setSources((cur) => cur.map((s) => (s.id === row.id ? updated : s)))
    } catch {
      setSources((cur) => cur.map((s) => (s.id === row.id ? row : s)))
      setBanner(t('intel.newsSources.updateFailed'))
    }
  }

  function requestDelete(row: NewsSource) {
    setConfirm({
      title: t('intel.newsSources.delete.title', { label: row.label }),
      body: t('intel.newsSources.delete.body'),
      confirmLabel: t('intel.newsSources.delete.confirm'),
      onConfirm: async () => {
        setConfirm(null)
        try {
          const res = await authFetch(`/api/intel/sources/${row.id}`, { method: 'DELETE' })
          if (!res.ok) {
            setBanner(t('intel.newsSources.updateFailed'))
            return
          }
          setSources((cur) => cur.filter((s) => s.id !== row.id))
        } catch {
          setBanner(t('intel.newsSources.updateFailed'))
        }
      },
    })
  }

  if (state === 'loading') return <Loading label={t('intel.newsSources.loading')} />
  if (state === 'error')
    return <ErrorState message={t('intel.newsSources.loadFailed')} onRetry={load} />

  if (sources.length === 0) {
    return (
      <EmptyState
        title={t('intel.newsSources.emptyTitle')}
        body={t('intel.newsSources.emptyBody')}
        action={
          <Button variant="secondary" size="sm" onClick={() => load()}>
            {t('intel.newsSources.retry')}
          </Button>
        }
      />
    )
  }

  const builtin = sources.filter((s) => s.provenance === 'builtin')
  const user = sources.filter((s) => s.provenance === 'user')

  const body = (
    <>
      <p className="intel-mon-hint">{t('intel.newsSources.latencyHint')}</p>
      <p className="intel-mon-hint">{t('intel.newsSources.cadenceHint')}</p>
      {banner && <div className="intel-wlc-add-err">{banner}</div>}
      <div className="intel-src-table-scroll">
        <table>
          <thead>
            <tr>
              <th>{t('intel.newsSources.col.source')}</th>
              <th>{t('intel.newsSources.col.kind')}</th>
              <th>{t('intel.newsSources.col.cadence')}</th>
              <th>{t('intel.newsSources.col.health')}</th>
              <th>{t('intel.newsSources.col.on')}</th>
              <th aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            <SectionDivider label={t('intel.newsSources.builtin', { count: builtin.length })} />
            {builtin.map((s) => (
              <NewsSourceRow
                key={s.id}
                row={s}
                onToggle={(row, next) => void patchRow(row, { enabled: next })}
                onCadenceChange={(row, next) => void patchRow(row, { cadence: next })}
                onDeleteRequest={requestDelete}
              />
            ))}
            <SectionDivider label={t('intel.newsSources.yours', { count: user.length })} />
            {user.length === 0 && (
              <tr>
                <td colSpan={COL_COUNT}>
                  <Text size="sm" tone="muted">
                    {t('intel.newsSources.noUserFeeds')}
                  </Text>
                </td>
              </tr>
            )}
            {user.map((s) => (
              <NewsSourceRow
                key={s.id}
                row={s}
                onToggle={(row, next) => void patchRow(row, { enabled: next })}
                onCadenceChange={(row, next) => void patchRow(row, { cadence: next })}
                onDeleteRequest={requestDelete}
              />
            ))}
          </tbody>
        </table>
      </div>
      <AddNewsSourceForm userCount={user.length} onAdded={load} />
      {confirm && <ConfirmDialog spec={confirm} onCancel={() => setConfirm(null)} />}
    </>
  )

  if (embedded) return body

  return (
    <div className="intel-mm-sources">
      <h3 className="intel-mm-list-title">{t('intel.newsSources.title')}</h3>
      <p className="intel-mm-settings-sub">{t(NEWS_SOURCES_SUBTITLE_KEY)}</p>
      {body}
    </div>
  )
}
