import { useState } from 'react'
import { t as translate, useT } from '../../../i18n'
import { Button, Cluster, Text } from '../../ui'
import type { BudgetAppInfo } from '../automations/datasync/budgetApps'
import type { ReviewItem } from './sync'

// One answer for many transactions: after a budget move or a long one-way stretch the review list
// can hold dozens of rows that all want the same side kept. Only plain transaction conflicts qualify
// (a refused write needs its own look):
// a category or group asks its own question, and an account's Starting Balance its own. The
// answer is asked twice, the second time saying how many rows change and where.

export function bulkItems(items: ReviewItem[]) {
  return items.filter((i) => (i.entity ?? 'txn') === 'txn' && i.kind === 'conflict')
}

type Keep = 'onw' | 'ynab'

/** What answering many at once returns: the ones that couldn't be answered stay in the list. */
export type KeptAll = { resolved: number; failed: { title: string; reason: string }[] }

/** The line naming what wasn't answered, or null when all were. */
export function notAnswered(failed: KeptAll['failed']): string | null {
  if (!failed.length) return null
  const [first] = failed
  const rest = failed.length - 1
  const vars = {
    count: failed.length,
    title: first!.title || translate('imports.bulk.one'),
    reason: first!.reason,
    rest,
  }
  return translate(rest ? 'imports.bulk.notAnsweredMore' : 'imports.bulk.notAnswered', vars)
}

export function BulkReview(props: {
  app: BudgetAppInfo
  items: ReviewItem[]
  busy: boolean
  onKeepAll: (keep: Keep, ids: string[]) => Promise<void>
}) {
  const { app, busy } = props
  const t = useT()
  const items = bulkItems(props.items)
  const [asking, setAsking] = useState<Keep | null>(null)
  if (items.length < 2) return null
  const n = items.length
  // Rows the kept side no longer has: keeping it deletes them on the other side.
  const deletes = asking
    ? items.filter((i) => (asking === 'onw' ? i.onw : i.ynab) === null).length
    : 0
  const where = asking === 'onw' ? app.name : t('imports.bulk.thisBook')
  return (
    <Cluster gap="--space-2" align="center">
      {asking ? (
        <>
          <Text size="sm">
            {t(deletes ? 'imports.bulk.confirmDeletes' : 'imports.bulk.confirm', {
              who: asking === 'onw' ? 'Open Net Worth' : app.name,
              n,
              where,
              deletes,
            })}
          </Text>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              const keep = asking
              setAsking(null)
              void props.onKeepAll(
                keep,
                items.map((i) => i.id),
              )
            }}
          >
            {t('imports.bulk.yesAll', { n })}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(null)}>
            {t('imports.common.cancel')}
          </Button>
        </>
      ) : (
        <>
          <Text size="sm" tone="faint">
            {t('imports.bulk.count', { n })}
          </Text>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAsking('onw')}>
            {t('imports.bulk.keepAllOnw')}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAsking('ynab')}>
            {t('imports.bulk.keepAllApp', { name: app.name })}
          </Button>
        </>
      )}
    </Cluster>
  )
}
