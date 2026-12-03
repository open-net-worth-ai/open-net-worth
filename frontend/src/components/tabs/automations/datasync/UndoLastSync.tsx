import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { timeAgo } from '../../../../utils/format'
import { Button, Cluster, Stack, Text } from '../../../ui'
import { detailOf } from '../../imports/runs'
import { useT } from '../../../../i18n'
import type { BudgetAppInfo } from './budgetApps'

// Undo the last sync here: what it changed in this book's transactions is put back, and the sync
// is switched off. Asked twice, the second time saying what happens on each side.

export function UndoLastSync({
  app,
  at,
  onDone,
}: {
  app: BudgetAppInfo
  at?: string | null
  onDone: () => void
}) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  if (!at && !result) return null

  async function undo() {
    setBusy(true)
    try {
      const r = await authFetch('/api/actual-budget/sync/undo-last', { method: 'POST' })
      if (!r.ok) {
        setResult(await detailOf(r, t('automations.datasync.undo.failed')))
        return
      }
      const body = (await r.json()) as { put_back: number; skipped: string[]; partly?: string[] }
      const left = body.skipped.length
        ? t('automations.datasync.undo.skipped', {
            count: body.skipped.length,
            names: body.skipped.slice(0, 3).join(', '),
          })
        : ''
      const partly = body.partly?.length
        ? t('automations.datasync.undo.partly', {
            count: body.partly.length,
            names: body.partly.slice(0, 3).join(', '),
          })
        : ''
      setResult(t('automations.datasync.undo.done', { count: body.put_back, left, partly }))
      onDone()
    } catch {
      setResult(t('automations.datasync.unreachable'))
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }

  return (
    <section className="a3-block" aria-label={t('automations.datasync.undo.title')}>
      <div className="a3-block-h">{t('automations.datasync.undo.title')}</div>
      <Stack gap="--space-2">
        {result ? (
          <span role="status">
            <Text size="sm">{result}</Text>
          </span>
        ) : asking ? (
          <>
            <Text size="sm">
              {t('automations.datasync.undo.explain', { ago: timeAgo(at!), app: app.name })}
            </Text>
            <Cluster gap="--space-2">
              <Button size="sm" disabled={busy} loading={busy} onClick={() => void undo()}>
                {t('automations.datasync.undo.confirm')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
                {t('automations.datasync.cancel')}
              </Button>
            </Cluster>
          </>
        ) : (
          <div>
            <Button size="sm" variant="secondary" onClick={() => setAsking(true)}>
              {t('automations.datasync.undo.button', { ago: timeAgo(at!) })}
            </Button>
          </div>
        )}
      </Stack>
    </section>
  )
}
