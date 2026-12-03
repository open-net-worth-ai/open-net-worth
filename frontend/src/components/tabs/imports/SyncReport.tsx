import { useState } from 'react'
import { Badge, Button, Cluster, Panel, SegmentedControl, Stack, SummaryBar, Text } from '../../ui'
import { useT } from '../../../i18n'
import { YNAB_APP, type BudgetAppInfo } from '../automations/datasync/budgetApps'
import { fDate } from '../../../utils/format'
import { ReviewCard } from './ReviewItem'
import { sendSync, useSyncStatus } from './sync'
import type { AssignedChange, CategoryChange, Note, RunRecord, TxnChange } from './runs'

// The report of a sync run: what went to YNAB, what came in, which Assigned figures moved, what
// was filed for review, deferred or refused. Empty sections are left out; a run that changed
// nothing says so. Long lists show 50 at a time.

const PAGE = 50

const money = (v: number | null | undefined, currency = '') =>
  v == null
    ? ''
    : `${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ''}`

function Paged<T>(props: { items: T[]; render: (page: T[]) => React.ReactNode; hidden?: number }) {
  const t = useT()
  const [shown, setShown] = useState(PAGE)
  const more = props.items.length - shown
  return (
    <Stack gap="--space-3">
      {props.render(props.items.slice(0, shown))}
      {more > 0 && (
        <Cluster>
          <Button size="sm" variant="secondary" onClick={() => setShown((n) => n + PAGE)}>
            {t('imports.sync.showMore', { n: Math.min(more, PAGE) })}
          </Button>
        </Cluster>
      )}
      {!!props.hidden && (
        <Text size="xs" tone="faint">
          {t('imports.sync.notStored', { n: props.hidden })}
        </Text>
      )}
    </Stack>
  )
}

function ChangeCell({ change }: { change: TxnChange }) {
  const t = useT()
  if (change.action === 'created') return <>{t('imports.results.created')}</>
  if (change.action === 'deleted') return <>{t('imports.review.deleted')}</>
  return (
    <Stack gap="--space-1">
      {change.fields.map((f) => (
        <Text key={f.name} size="sm">
          {f.name} {f.before || '—'} → {f.after || '—'}
        </Text>
      ))}
    </Stack>
  )
}

function TxnTable({ changes }: { changes: TxnChange[] }) {
  const t = useT()
  return (
    <table className="imp-table">
      <thead>
        <tr>
          <th>{t('imports.review.field.date')}</th>
          <th>{t('imports.review.field.payee')}</th>
          <th>{t('imports.pane.account')}</th>
          <th className="imp-table__num">{t('imports.review.field.amount')}</th>
          <th>{t('imports.sync.change')}</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((c, i) => (
          <tr key={`${c.txn_id}-${i}`}>
            <td data-label={t('imports.review.field.date')}>
              {c.date ? fDate(c.date, 'short', 'always') : ''}
            </td>
            <td data-label={t('imports.review.field.payee')} className="imp-table__wrap">
              {c.payee || t('imports.common.noPayee')}
            </td>
            <td data-label={t('imports.pane.account')}>{c.account}</td>
            <td data-label={t('imports.review.field.amount')} className="imp-table__num">
              {money(c.amount, c.currency)}
            </td>
            <td data-label={t('imports.sync.change')} className="imp-table__wrap">
              <ChangeCell change={c} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Transactions({ run }: { run: RunRecord }) {
  const t = useT()
  const all = run.txn_changes ?? []
  const sent = all.filter((c) => c.direction === 'sent')
  const pulled = all.filter((c) => c.direction === 'pulled')
  const [tab, setTab] = useState<'sent' | 'pulled'>(
    sent.length || !pulled.length ? 'sent' : 'pulled',
  )
  if (all.length === 0) return null
  const totals = run.totals
  return (
    <Panel title={t('imports.results.transactions')}>
      <Stack gap="--space-3">
        <SegmentedControl
          ariaLabel={t('imports.sync.direction')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'sent', label: t('imports.sync.sentN', { n: totals?.sent ?? sent.length }) },
            {
              value: 'pulled',
              label: t('imports.sync.pulledN', { n: totals?.pulled ?? pulled.length }),
            },
          ]}
        />
        <Paged
          key={tab}
          items={tab === 'sent' ? sent : pulled}
          hidden={run.not_stored?.txn_changes}
          render={(page) => <TxnTable changes={page} />}
        />
      </Stack>
    </Panel>
  )
}

function AssignedTable({ app, changes }: { app: BudgetAppInfo; changes: AssignedChange[] }) {
  const t = useT()
  return (
    <table className="imp-table">
      <thead>
        <tr>
          <th>{t('imports.review.field.category')}</th>
          <th>{t('imports.sync.month')}</th>
          <th className="imp-table__num">{t('imports.sync.beforeAfter')}</th>
          <th>{t('imports.sync.direction')}</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((c, i) => (
          <tr key={`${c.category}-${c.month}-${i}`}>
            <td data-label={t('imports.review.field.category')} className="imp-table__wrap">
              {c.category}
            </td>
            <td data-label={t('imports.sync.month')}>{c.month}</td>
            <td data-label={t('imports.sync.beforeAfter')} className="imp-table__num">
              {money(c.before)} → {money(c.after)}
            </td>
            <td data-label={t('imports.sync.direction')}>
              {c.direction === 'sent'
                ? t('imports.sync.sentTo', { name: app.name })
                : t('imports.sync.pulledIn')}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CategoryLines({ changes }: { changes: CategoryChange[] }) {
  return (
    <Stack gap="--space-2">
      {changes.map((c, i) => (
        <Text key={`${c.text}-${i}`} size="sm">
          {c.text}
        </Text>
      ))}
    </Stack>
  )
}

function Notes({ title, notes, hidden }: { title: string; notes: Note[]; hidden?: number }) {
  const t = useT()
  if (notes.length === 0) return null
  return (
    <Panel title={title} badge={notes.length}>
      <Stack gap="--space-3">
        {notes.map((n, i) => (
          <div key={`${n.item}-${i}`}>
            <Text size="sm" weight={600}>
              {n.item}
            </Text>
            <Text as="div" size="xs" tone="faint">
              {n.reason}
            </Text>
          </div>
        ))}
        {!!hidden && (
          <Text size="xs" tone="faint">
            {t('imports.sync.notStored', { n: hidden })}
          </Text>
        )}
      </Stack>
    </Panel>
  )
}

function Conflicts({ app, run }: { app: BudgetAppInfo; run: RunRecord }) {
  const t = useT()
  const live = useSyncStatus(true, app).data
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const filed = run.conflicts ?? []
  if (filed.length === 0) return null
  // An open item is shown as it stands now, so it keeps its own kind and buttons.
  const open = new Map((live?.conflicts ?? []).map((c) => [c.id, c]))

  async function keep(id: string, side: 'onw' | 'ynab', choice?: string) {
    setBusy(id)
    setError(await sendSync(`/conflicts/${id}/resolve`, 'POST', { keep: side, choice }, app))
    setBusy(null)
  }

  return (
    <Panel title={t('imports.sync.conflictsFiled')} badge={filed.length}>
      <Stack gap="--space-4">
        {error && (
          <Text size="sm" tone="bad">
            {error}
          </Text>
        )}
        {filed.map((c) =>
          open.has(c.id) ? (
            <ReviewCard
              key={c.id}
              app={app}
              item={
                open.get(c.id) ?? {
                  id: c.id,
                  kind: 'conflict',
                  title: c.description,
                  reason: c.reason,
                  onw: c.onw_value,
                  ynab: c.ynab_value,
                }
              }
              busy={busy === c.id || !!live?.running}
              onKeep={(side, choice) => void keep(c.id, side, choice)}
            />
          ) : (
            <Cluster key={c.id} gap="--space-2">
              <Text size="sm">{c.description}</Text>
              <Badge tone="muted">{t('imports.sync.resolved')}</Badge>
            </Cluster>
          ),
        )}
        {!!run.not_stored?.conflicts && (
          <Text size="xs" tone="faint">
            {t('imports.sync.notStored', { n: run.not_stored.conflicts })}
          </Text>
        )}
      </Stack>
    </Panel>
  )
}

export function SyncSections({ app = YNAB_APP, run }: { app?: BudgetAppInfo; run: RunRecord }) {
  const tr = useT()
  const t = run.totals
  const assigned = run.assigned_changes ?? []
  const categories = run.category_changes ?? []
  const quiet = !!t && !Object.values(t).some(Boolean)
  if (!t) return null
  return (
    <>
      {quiet && run.status === 'done' ? (
        <Panel title={tr('imports.sync.result')}>
          <Text size="sm">{tr('imports.sync.nothingChanged')}</Text>
        </Panel>
      ) : (
        <SummaryBar
          cards={[
            { label: tr('imports.sync.sent'), value: String(t.sent) },
            { label: tr('imports.sync.pulled'), value: String(t.pulled) },
            { label: tr('imports.sync.assignedChanges'), value: String(t.assigned) },
            { label: tr('imports.results.categories'), value: String(t.categories ?? 0) },
            {
              label: tr('imports.sync.conflictsFiled'),
              value: String(t.conflicts),
              tone: t.conflicts ? 'warn' : undefined,
            },
            { label: tr('imports.sync.deferred'), value: String(t.deferred) },
            {
              label: tr('imports.sync.errors'),
              value: String(t.errors),
              tone: t.errors ? 'neg' : undefined,
            },
          ]}
        />
      )}
      <Transactions run={run} />
      {assigned.length > 0 && (
        <Panel title={tr('imports.sync.assigned')}>
          <Paged
            items={assigned}
            hidden={run.not_stored?.assigned_changes}
            render={(page) => <AssignedTable app={app} changes={page} />}
          />
        </Panel>
      )}
      {categories.length > 0 && (
        <Panel title={tr('imports.results.categories')} badge={categories.length}>
          <Paged
            items={categories}
            hidden={run.not_stored?.category_changes}
            render={(page) => <CategoryLines changes={page} />}
          />
        </Panel>
      )}
      <Notes
        title={tr('imports.sync.worthKnowing')}
        notes={run.notes ?? []}
        hidden={run.not_stored?.notes}
      />
      <Conflicts app={app} run={run} />
      <Notes
        title={tr('imports.sync.deferred')}
        notes={run.deferred ?? []}
        hidden={run.not_stored?.deferred}
      />
      <Notes
        title={tr('imports.sync.errors')}
        notes={run.errors ?? []}
        hidden={run.not_stored?.errors}
      />
    </>
  )
}
