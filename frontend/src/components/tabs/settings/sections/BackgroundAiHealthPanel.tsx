// Settings → AI usage → Background AI tasks. How each background AI task (Intel analysis, news
// screening, briefings, …) has been doing over the last 24 hours, over GET
// /api/ai/background-health — an in-memory record that resets when the server restarts
// (backend/core/background_ai_health.py), so the panel says since when it counts.
//
// Why it exists: these calls failed in silence. On 2026-11-19 Claude refused Intel analysis for
// six days and the only sign was takes quietly going stale. Same ds.tsx primitives and table
// classes as ModelTelemetryPanel, so the two read as one surface.
import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { useCachedFetchState } from '../../../../state/queryCache'
import { timeAgo } from '../../../../utils/format'
import { useT } from '../../../../i18n'
import { Badge, Btn, Empty, Panel, useSectionBusy } from '../ds'
import type { BadgeTone } from '../ds'

export interface BackgroundAiTask {
  source: string
  label: string
  status: 'working' | 'recovering' | 'failing'
  calls_24h: number
  failures_24h: number
  last_success_at: string | null
  last_failure_at: string | null
  problem: string | null
}

interface BackgroundAiHealth {
  since?: string
  tasks?: BackgroundAiTask[]
}

const HEALTH_PATH = '/api/ai/background-health'

const STATUS: Record<BackgroundAiTask['status'], { labelKey: string; tone: BadgeTone }> = {
  working: { labelKey: 'settings.aiHealth.status.working', tone: 'good' },
  recovering: { labelKey: 'settings.aiHealth.status.recovering', tone: 'warn' },
  failing: { labelKey: 'settings.aiHealth.status.failing', tone: 'bad' },
}

async function getJson<T>(path: string): Promise<T> {
  const r = await authFetch(path)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<T>
}

function TaskRow({ task }: { task: BackgroundAiTask }) {
  const t = useT()
  const status = STATUS[task.status] ?? STATUS.working
  return (
    <tr>
      <th className="rd-telemetry-model" scope="row">
        <span className="rd-telemetry-row-label">{task.label}</span>
        {task.problem ? <span className="rd-telemetry-row-samples">{task.problem}</span> : null}
      </th>
      <td className="rd-telemetry-reliability" data-label={t('settings.aiHealth.col.status')}>
        <Badge tone={status.tone}>{t(status.labelKey)}</Badge>
      </td>
      <td className="rd-telemetry-metric" data-label={t('settings.aiHealth.col.last24h')}>
        {t('settings.aiHealth.failedOf', { failed: task.failures_24h, calls: task.calls_24h })}
      </td>
      <td className="rd-telemetry-metric" data-label={t('settings.aiHealth.col.lastSuccess')}>
        {task.last_success_at ? timeAgo(task.last_success_at) : t('settings.aiHealth.never')}
      </td>
    </tr>
  )
}

export function BackgroundAiHealthPanel() {
  const t = useT()
  const [retrying, setRetrying] = useState(false)
  const query = useCachedFetchState<BackgroundAiHealth>(
    HEALTH_PATH,
    () => getJson<BackgroundAiHealth>(HEALTH_PATH),
    { staleTime: 30_000 },
  )
  useSectionBusy(query.initialLoading && !query.data)

  const tasks = Array.isArray(query.data?.tasks) ? query.data.tasks : []
  const since = query.data?.since
  const showError = Boolean(query.error && !query.data)
  const showEmpty = !showError && !query.initialLoading && tasks.length === 0

  async function retry() {
    setRetrying(true)
    try {
      await query.refresh()
    } finally {
      setRetrying(false)
    }
  }

  return (
    <Panel title={t('settings.aiHealth.title')} sub={t('settings.aiHealth.sub')}>
      <span className="rd-help">
        {since
          ? t('settings.aiHealth.countedSinceAgo', { ago: timeAgo(since) })
          : t('settings.aiHealth.countedSince')}
      </span>

      {showError ? (
        <Empty
          title={t('settings.aiHealth.loadFailed')}
          body={t('settings.aiHealth.loadFailed.body')}
          action={
            <Btn size="xs" onClick={() => void retry()}>
              {retrying ? t('settings.aiHealth.retrying') : t('settings.aiHealth.retry')}
            </Btn>
          }
        />
      ) : showEmpty ? (
        <Empty title={t('settings.aiHealth.empty')} body={t('settings.aiHealth.empty.body')} />
      ) : (
        <div className="rd-telemetry-table-wrap">
          <table className="rd-telemetry-table" aria-label={t('settings.aiHealth.title')}>
            <thead>
              <tr>
                <th scope="col">{t('settings.aiHealth.col.task')}</th>
                <th scope="col">{t('settings.aiHealth.col.status')}</th>
                <th scope="col">{t('settings.aiHealth.col.last24h')}</th>
                <th scope="col">{t('settings.aiHealth.col.lastSuccess')}</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <TaskRow key={task.source} task={task} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
