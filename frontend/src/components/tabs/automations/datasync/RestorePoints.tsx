import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { timeAgo } from '../../../../utils/format'
import { Button, Stack, Text } from '../../../ui'
import { t as translate, useT } from '../../../../i18n'
import type { BudgetAppInfo } from './budgetApps'

// Actual's budget as it was before a sync wrote to it: the last few, kept only for runs that
// wrote. Downloaded as the zip Actual's own Import takes, so a bad sync can be undone there.

export interface RestorePoint {
  id: string
  created_at: string
  budget: string
  bytes: number
}

async function download(point: RestorePoint): Promise<string | null> {
  try {
    // Actual only: YNAB keeps no copy of a plan, so there is no such route for it.
    const r = await authFetch(`/api/actual-budget/restore-points/${encodeURIComponent(point.id)}`)
    if (!r.ok) return translate('automations.datasync.restore.downloadFailed')
    const url = URL.createObjectURL(await r.blob())
    const link = document.createElement('a')
    link.href = url
    link.download = `actual-${point.id}.zip`
    link.click()
    URL.revokeObjectURL(url)
    return null
  } catch {
    return translate('automations.datasync.unreachable')
  }
}

export function RestorePoints({
  app,
  points,
  unavailable = false,
}: {
  app: BudgetAppInfo
  points: RestorePoint[]
  unavailable?: boolean
}) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  if (unavailable)
    return (
      <section className="a3-block" aria-label={t('automations.datasync.restore.aria')}>
        <div className="a3-block-h">{t('automations.datasync.restore.noUndo')}</div>
        <div className="a3-block-note">
          {t('automations.datasync.restore.encrypted', { app: app.name })}
        </div>
      </section>
    )
  if (points.length === 0) return null
  return (
    <section className="a3-block" aria-label={t('automations.datasync.restore.aria')}>
      <div className="a3-block-h">{t('automations.datasync.restore.title')}</div>
      <div className="a3-block-note">
        {t('automations.datasync.restore.note', { app: app.name })}
      </div>
      <Stack gap="--space-1">
        {points.map((p) => (
          <div key={p.id}>
            <Button size="sm" variant="ghost" onClick={() => void download(p).then(setError)}>
              {t('automations.datasync.restore.point', {
                ago: timeAgo(p.created_at),
                kb: Math.max(1, Math.round(p.bytes / 1024)),
              })}
            </Button>
          </div>
        ))}
        {error && (
          <Text size="xs" tone="bad">
            {error}
          </Text>
        )}
      </Stack>
    </section>
  )
}
