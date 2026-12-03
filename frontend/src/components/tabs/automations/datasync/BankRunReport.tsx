import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { LuciusMark } from '../../../../ui/icons'
import { authFetch } from '../../../../api/client'
import { useCategories } from '../../../../hooks/useCategories'
import { useChatComposerOptional } from '../../../../state/chatComposer'
import { invalidateQueryCache, useQueryCache } from '../../../../state/queryCache'
import { fDate, getBaseCurrency } from '../../../../utils/format'
import { fCur } from '../../accounts/format'
import {
  Badge,
  Button,
  Cluster,
  ConfirmDialog,
  ErrorState,
  Modal,
  Skeleton,
  Text,
} from '../../../ui'
import {
  STATUS_LABEL,
  STATUS_TONE,
  formatDuration,
  formatWhen,
  useRun,
  type RunRecord,
} from '../../imports/runs'
import { useTransactionSurfaces } from '../../accounts/transactionSurfacesContext'
import { bankSyncSend } from './bankSync'
import { t as translate, useT, type TFunction } from '../../../../i18n'

// One bank sync run, opened from its History row (ADR 2026-11-13): one line on what it did; the
// transactions it booked, by day, drawn as the Accounts register draws them (its own classes and
// category pill: payee, category or Uncategorized, amount), each opening its detail drawer
// OVER the report so you can go row by row; View in register and Categorize with Lucius in the
// footer (owner, 2026-11-14), and Undo this run (Amendment 13). The account shows only when the
// run read more than one.

const DID: { count: string; sayKey: string }[] = [
  { count: 'already_booked', sayKey: 'automations.datasync.run.did.alreadyBooked' },
  // A card payment filed as one transfer — from two new rows, or from rows already in the book
  // (a leg that settled, ADR 2026-11-13 Amendment 19) — so a run that booked nothing new still
  // says what it changed.
  { count: 'card_payments', sayKey: 'automations.datasync.run.did.cardPayments' },
  { count: 'pending', sayKey: 'automations.datasync.run.did.pending' },
  { count: 'settled', sayKey: 'automations.datasync.run.did.settled' },
  { count: 'pending_removed', sayKey: 'automations.datasync.run.did.pendingRemoved' },
  { count: 'pending_skipped', sayKey: 'automations.datasync.run.did.pendingSkipped' },
  { count: 'to_review', sayKey: 'automations.datasync.run.did.toReview' },
  { count: 'linked', sayKey: 'automations.datasync.run.did.linked' },
  { count: 'deleted_before', sayKey: 'automations.datasync.run.did.deletedBefore' },
  { count: 'held', sayKey: 'automations.datasync.run.did.held' },
  { count: 'errors', sayKey: 'automations.datasync.run.did.errors' },
]

/** "ACME sync": the bank's name, or a plain "Bank sync" when the run names none. */
const syncName = (t: TFunction, r: RunRecord) =>
  t('automations.datasync.run.syncName', {
    name: r.plan_name || t('automations.datasync.run.bank'),
  })

interface BookedRow {
  id: string
  date: string
  description: string
  payee_name?: string | null
  category: string | null
  from_account_id: string | null
  from_amount: number | null
  from_currency: string | null
  from_account_name?: string | null
  to_amount: number | null
  to_currency: string | null
  to_account_name?: string | null
  // A foreign charge: what the merchant charged, beside the amount the account paid.
  original_amount?: number | null
  original_currency?: string | null
}

function useBooked(runId: string) {
  const key = `/api/transactions?batch_id=${encodeURIComponent(`bank_sync:${runId}`)}`
  return useQueryCache<BookedRow[]>(key, async () => {
    const r = await authFetch(key)
    if (!r.ok) throw new Error(translate('automations.datasync.run.bookedFailed'))
    const body = await r.json()
    return (Array.isArray(body) ? body : (body.transactions ?? body.items ?? [])) as BookedRow[]
  })
}

const text = (v: unknown) =>
  typeof v === 'string' ? v : v && typeof v === 'object' ? Object.values(v).join(': ') : ''

export function BankRunReport({ runId, onClose }: { runId: string; onClose: () => void }) {
  const t = useT()
  const run = useRun(runId)
  const r = run.data
  const counts = (r?.counts ?? {}) as unknown as Record<string, number>
  const booked = (counts.booked ?? 0) > 0
  const undoable = (counts.undoable ?? 0) > 0 && !counts.undone
  return (
    <Modal
      open
      size="md"
      className="bs-run-modal"
      onClose={onClose}
      title={
        r ? (
          <Cluster gap="--space-3">
            {syncName(t, r)}
            {r.status !== 'done' && (
              <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
            )}
          </Cluster>
        ) : (
          t('automations.datasync.run.sync')
        )
      }
      subtitle={
        r
          ? [
              formatWhen(r.started_at),
              formatDuration(r),
              r.trigger === 'scheduled'
                ? t('automations.datasync.run.scheduled')
                : t('automations.datasync.run.startedByYou'),
            ].join(' · ')
          : undefined
      }
      footer={
        r && (booked || undoable) ? (
          <RunFooter
            r={r}
            counts={counts}
            undoable={undoable}
            onClose={onClose}
            onUndone={() => void run.refresh()}
          />
        ) : undefined
      }
    >
      {run.error ? (
        <ErrorState
          message={
            run.error instanceof Error
              ? run.error.message
              : t('automations.datasync.run.loadFailed')
          }
          onRetry={() => void run.refresh()}
        />
      ) : !r ? (
        <Skeleton height={120} />
      ) : (
        <RunBody r={r} counts={counts} />
      )}
    </Modal>
  )
}

function RunBody({ r, counts }: { r: RunRecord; counts: Record<string, number> }) {
  const t = useT()
  const did = DID.filter((d) => (counts[d.count] ?? 0) > 0).map((d) =>
    t(d.sayKey, { count: counts[d.count]! }),
  )
  const problems = [...(r.errors ?? []), ...((r.warnings ?? []) as unknown[])].map(text)
  const n = counts.booked ?? 0
  return (
    <div className="bs-run">
      {r.status === 'failed' ? (
        <Text size="sm" tone="bad">
          {r.error || t('automations.datasync.run.failed')}
        </Text>
      ) : (
        <p className="bs-run-sum">
          {n > 0 && <Check size={15} className="bs-run-ok" aria-hidden="true" />}
          <strong>
            {n
              ? t('automations.datasync.run.booked', { count: n })
              : t('automations.datasync.run.nothingNew')}
          </strong>
          {did.length > 0 && <span className="bs-run-facts">{did.join(' · ')}</span>}
        </p>
      )}
      {counts.undone ? (
        <Text size="sm" tone="muted">
          {t('automations.datasync.run.undone')}
        </Text>
      ) : null}
      {problems.map((p, i) => (
        <Text key={i} size="sm" tone="warn">
          {p}
        </Text>
      ))}
      {n > 0 && <Booked runId={r.id} />}
    </div>
  )
}

function RunFooter({
  r,
  counts,
  undoable,
  onClose,
  onUndone,
}: {
  r: RunRecord
  counts: Record<string, number>
  undoable: boolean
  onClose: () => void
  onUndone: () => void
}) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <div className="bs-run-foot">
      {undoable && <UndoRun r={r} counts={counts} onUndone={onUndone} />}
      <Button
        size="sm"
        onClick={() => {
          onClose()
          void navigate({
            to: '/accounts',
            search: {
              batch: `bank_sync:${r.id}`,
              batchLabel: `${syncName(t, r)} · ${formatWhen(r.started_at)}`,
            } as never,
          } as never)
        }}
      >
        {t('automations.datasync.run.viewInRegister')}
      </Button>
      <CategorizeWithLucius r={r} onClose={onClose} />
    </div>
  )
}

/** Undo this run: its rows removed, what it dropped restored, its rows held for a decision in
 *  Needs your review (never silently booked again). The dialog says so before anything moves; the
 *  server's refusal (a later sync changed the book) is shown in it. */
function UndoRun({
  r,
  counts,
  onUndone,
}: {
  r: RunRecord
  counts: Record<string, number>
  onUndone: () => void
}) {
  const t = useT()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const booked = counts.booked ?? 0
  const dropped = counts.pending_removed ?? 0
  const paired = counts.card_payments ?? 0
  const close = () => {
    if (busy) return
    setAsking(false)
    setError(null)
  }
  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await bankSyncSend(`/${r.provider}/runs/${r.id}/undo`, 'POST')
      invalidateQueryCache(
        (key) => key.startsWith('/api/imports/runs') || key.startsWith('/api/transactions'),
      )
      setAsking(false)
      onUndone()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('automations.datasync.run.didntWorkLater'))
    } finally {
      setBusy(false)
    }
  }
  // What Undo does, in the order it matters; a run that only filed a transfer from rows already
  // in the book removes nothing, so it never says "removes the 0 transactions".
  const does = [
    booked > 0 && t('automations.datasync.run.undo.removes', { count: booked }),
    dropped > 0 && t('automations.datasync.run.undo.brings', { count: dropped }),
    paired > 0 && t('automations.datasync.run.undo.turns'),
  ].filter(Boolean) as string[]
  const says = does.length
    ? t('automations.datasync.run.undo.this', {
        list:
          does.length > 1
            ? t('automations.datasync.run.undo.listAnd', {
                rest: does.slice(0, -1).join(', '),
                last: does[does.length - 1]!,
              })
            : does[0]!,
      })
    : t('automations.datasync.run.undo.generic')
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>
        {t('automations.datasync.run.undo.button')}
      </Button>
      <ConfirmDialog
        data={
          asking
            ? {
                title: t('automations.datasync.run.undo.title'),
                confirmLabel: t('automations.datasync.run.undo.button'),
                danger: true,
                confirmDisabled: busy,
                body: (
                  <>
                    <p>{t('automations.datasync.run.undo.balances', { says })}</p>
                    <p>{t('automations.datasync.run.undo.rowsWait')}</p>
                    {error && (
                      <div role="alert">
                        <Text size="sm" tone="bad">
                          {error}
                        </Text>
                      </div>
                    )}
                  </>
                ),
              }
            : null
        }
        onConfirm={() => void confirm()}
        onCancel={close}
      />
    </>
  )
}

/** Hands Lucius exactly this run's uncategorized rows: how many, from when to when, in which
 *  accounts, and "all of them". His transaction tool can't filter by run, so a bare "these"
 *  became "this month" and skipped the rest (owner test, 2026-11-14). The prompt lands in his
 *  box, in a new conversation, for the user to send. */
function CategorizeWithLucius({ r, onClose }: { r: RunRecord; onClose: () => void }) {
  const tr = useT()
  const booked = useBooked(r.id)
  const composer = useChatComposerOptional() // only an offer: no chat here, no button
  const open = (booked.data ?? []).filter((t) => !t.category)
  if (!open.length || !composer) return null
  const dates = open.map((t) => t.date).sort()
  const first = dates[0]!
  const last = dates[dates.length - 1]!
  const accounts = [...new Set(open.map(accountOf))].filter(Boolean)
  const span = first === last ? fDate(first) : `${fDate(first)} – ${fDate(last)}`
  const prompt =
    `Categorize the ${open.length} uncategorized ${open.length === 1 ? 'transaction' : 'transactions'} ` +
    `the ${r.plan_name || 'bank'} sync booked on ${fDate(r.started_at.slice(0, 10))}: all of them, ` +
    `dated ${span}${accounts.length ? `, in ${accounts.join(', ')}` : ''}.`
  return (
    <Button
      size="sm"
      variant="primary"
      className="bs-run-lucius"
      iconLeft={<LuciusMark size={13} aria-hidden="true" />}
      onClick={() => {
        composer.setPendingText(prompt)
        composer.requestOpen(true)
        onClose()
      }}
    >
      {tr('automations.datasync.run.categorize')}
    </Button>
  )
}

const accountOf = (t: BookedRow) =>
  (t.from_account_id ? t.from_account_name : t.to_account_name) || ''

function Booked({ runId }: { runId: string }) {
  const tr = useT()
  const booked = useBooked(runId)
  const { openTransactionById } = useTransactionSurfaces()
  const { catMap } = useCategories()
  if (booked.initialLoading) return <Skeleton height={80} />
  if (booked.error)
    return (
      <Text size="sm" tone="bad">
        {tr('automations.datasync.run.bookedFailed')}
      </Text>
    )
  const rows = booked.data ?? []
  const manyAccounts = new Set(rows.map(accountOf)).size > 1
  const days: [string, BookedRow[]][] = []
  for (const t of rows) {
    const day = days[days.length - 1]
    if (day && day[0] === t.date) day[1].push(t)
    else days.push([t.date, [t]])
  }
  return (
    <div className="bs-run-days" aria-label={tr('automations.datasync.run.bookedAria')}>
      {days.map(([date, txns]) => (
        <section key={date} className="bs-run-day">
          <h4 className="bs-run-date">{fDayLabel(date)}</h4>
          <ul className="bs-run-list">
            {txns.map((t) => (
              <BookedLine
                key={t.id}
                t={t}
                manyAccounts={manyAccounts}
                category={t.category ? catMap[t.category] : undefined}
                onOpen={() =>
                  openTransactionById(t.id, t.payee_name || t.description, { overModal: true })
                }
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** One booked transaction, drawn with the register's own cell classes. */
function BookedLine({
  t,
  manyAccounts,
  category,
  onOpen,
}: {
  t: BookedRow
  manyAccounts: boolean
  category?: { label: string; color: string }
  onOpen: () => void
}) {
  const tr = useT()
  const out = !!t.from_account_id
  const amount = out ? -(t.from_amount ?? 0) : (t.to_amount ?? 0)
  const currency = (out ? t.from_currency : t.to_currency) ?? undefined
  return (
    <li>
      <button
        type="button"
        className="bs-run-row"
        aria-label={tr('automations.datasync.run.openRow', { name: t.payee_name || t.description })}
        onClick={onOpen}
      >
        <span className="bs-run-payee">
          <span className="acct-payee-nm">{t.payee_name || t.description}</span>
          {manyAccounts && <span className="acct-payee-sub">{accountOf(t)}</span>}
        </span>
        <span className="bs-run-cat">
          {t.category ? (
            <CategoryPill meta={category} />
          ) : (
            <span className="acct-unsorted">{tr('automations.datasync.run.uncategorized')}</span>
          )}
        </span>
        <span className={`acct-td-amt ${amount < 0 ? 'neg' : 'pos'}`}>
          <span className="acct-amt-main">
            {`${amount < 0 ? '−' : '+'}${fCur(Math.abs(amount), currency ?? getBaseCurrency(), { cents: true })}`}
          </span>
          {t.original_amount != null && t.original_currency && (
            <span className="acct-amt-orig">
              {fCur(Math.abs(t.original_amount), t.original_currency, { cents: true })}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

/** The register's category pill (TxnRow's `categoryPill`): the category's colour, tinted. */
function CategoryPill({ meta }: { meta?: { label: string; color: string } }) {
  const t = useT()
  const color = meta?.color || '#7c8595'
  return (
    <span className="acct-pill" style={{ background: color + '26', color }}>
      {meta?.label || t('automations.datasync.run.uncategorized')}
    </span>
  )
}

/** "Sat, Nov 14" — one run spans days, not years. */
function fDayLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? iso
    : `${d.toLocaleDateString(undefined, { weekday: 'short' })}, ${fDate(d, 'short', 'never')}`
}
