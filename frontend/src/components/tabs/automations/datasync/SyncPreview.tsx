import { useState } from 'react'
import { authFetch } from '../../../../api/client'
import { Button, Stack, Text } from '../../../ui'
import { detailOf } from '../../imports/runs'
import { useT, type TFunction } from '../../../../i18n'
import type { BudgetAppInfo } from './budgetApps'

// A dry run of the next sync: the app is read and every transaction and month's Assigned decided
// by the run's own rules, and nothing is written on either side. Each line says what would change
// and where, with a few of the rows by date and payee.

export interface PreviewResult {
  transactions: { counts: Record<string, number>; samples: Record<string, string[]> }
  assigned?: { counts: Record<string, number> }
  categories?: { counts: Record<string, number>; samples: Record<string, string[]> }
  categories_left_out?: boolean
}

const TXN_LINE: Record<string, string> = {
  add_there: 'automations.datasync.preview.txn.addThere',
  change_there: 'automations.datasync.preview.txn.changeThere',
  delete_there: 'automations.datasync.preview.txn.deleteThere',
  add_here: 'automations.datasync.preview.txn.addHere',
  change_here: 'automations.datasync.preview.txn.changeHere',
  delete_here: 'automations.datasync.preview.txn.deleteHere',
  merge: 'automations.datasync.preview.txn.merge',
  review: 'automations.datasync.preview.txn.review',
  held: 'automations.datasync.preview.txn.held',
}

const CATEGORY_LINE: Record<string, string> = {
  name_there: 'automations.datasync.preview.cat.nameThere',
  name_here: 'automations.datasync.preview.cat.nameHere',
  group_there: 'automations.datasync.preview.cat.groupThere',
  group_here: 'automations.datasync.preview.cat.groupHere',
  hidden_there: 'automations.datasync.preview.cat.hiddenThere',
  hidden_here: 'automations.datasync.preview.cat.hiddenHere',
  hide_there: 'automations.datasync.preview.cat.hideThere',
  new_here: 'automations.datasync.preview.cat.newHere',
  new_there: 'automations.datasync.preview.cat.newThere',
  review: 'automations.datasync.preview.cat.review',
}

function txnLine(t: TFunction, kind: string, n: number, app: string): string {
  const items = t('automations.datasync.preview.txnCount', { count: n })
  const key = TXN_LINE[kind]
  return key ? t(key, { items, app }) : t('automations.datasync.preview.other', { items, kind })
}

function categoryLine(t: TFunction, kind: string, n: number, app: string): string {
  const items = t('automations.datasync.preview.categoryCount', { count: n })
  const key = CATEGORY_LINE[kind]
  return key ? t(key, { items, app }) : t('automations.datasync.preview.other', { items, kind })
}

export function usePreview(app: BudgetAppInfo) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<PreviewResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  async function run() {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const r = await authFetch(`${app.apiPrefix}/sync/preview`, { method: 'POST' })
      if (!r.ok) setError(await detailOf(r, t('automations.datasync.preview.failed')))
      else setResult((await r.json()) as PreviewResult)
    } catch {
      setError(t('automations.datasync.unreachable'))
    } finally {
      setBusy(false)
    }
  }
  return { busy, result, error, run, close: () => (setResult(null), setError(null)) }
}

export function SyncPreviewPanel({
  app,
  preview,
}: {
  app: BudgetAppInfo
  preview: ReturnType<typeof usePreview>
}) {
  const t = useT()
  const { result, error } = preview
  if (!result && !error) return null
  const tx = Object.entries(result?.transactions.counts ?? {}).filter(([, n]) => n > 0)
  const assigned = result?.assigned?.counts ?? {}
  const cats = Object.entries(result?.categories?.counts ?? {}).filter(([, n]) => n > 0)
  const nothing =
    result && tx.length === 0 && Object.keys(assigned).length === 0 && cats.length === 0
  return (
    <section className="a3-block" aria-label={t('automations.datasync.preview.title')}>
      <div className="a3-block-h">{t('automations.datasync.preview.title')}</div>
      <div className="a3-block-note">{t('automations.datasync.preview.note')}</div>
      <Stack gap="--space-2">
        {error && (
          <Text size="sm" tone="bad">
            {error}
          </Text>
        )}
        {nothing && <Text size="sm">{t('automations.datasync.preview.nothing')}</Text>}
        {tx.map(([kind, n]) => (
          <Stack key={kind} gap="--space-1">
            <Text size="sm">{txnLine(t, kind, n, app.name)}</Text>
            {(result?.transactions.samples[kind] ?? []).map((s) => (
              <Text key={s} size="xs" tone="faint">
                {s}
              </Text>
            ))}
          </Stack>
        ))}
        {!!assigned.change_there && (
          <Text size="sm">
            {t('automations.datasync.preview.assignedThere', {
              count: assigned.change_there,
              app: app.name,
            })}
          </Text>
        )}
        {!!assigned.change_here && (
          <Text size="sm">
            {t('automations.datasync.preview.assignedHere', {
              count: assigned.change_here,
              app: app.name,
            })}
          </Text>
        )}
        {!!assigned.review && (
          <Text size="sm">
            {t('automations.datasync.preview.assignedReview', { count: assigned.review })}
          </Text>
        )}
        {cats.map(([kind, n]) => (
          <Stack key={`c-${kind}`} gap="--space-1">
            <Text size="sm">{categoryLine(t, kind, n, app.name)}</Text>
            {(result?.categories?.samples[kind] ?? []).map((s) => (
              <Text key={s} size="xs" tone="faint">
                {s}
              </Text>
            ))}
          </Stack>
        ))}
        {result?.categories_left_out && (
          <Text size="xs" tone="faint">
            {t('automations.datasync.preview.categoriesLeftOut')}
          </Text>
        )}
        <div>
          <Button size="sm" variant="ghost" onClick={preview.close}>
            {t('automations.datasync.preview.close')}
          </Button>
        </div>
      </Stack>
    </section>
  )
}
