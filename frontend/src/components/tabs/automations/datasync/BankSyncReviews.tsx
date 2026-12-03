import { useState } from 'react'
import { fCurrency, fDate, fTime } from '../../../../utils/format'
import { Button, ConfirmDialog, ErrorState } from '../../../ui'
import {
  bankSyncSend,
  useBankReviews,
  type BankReview,
  type BankRowView,
  type BankUndoneRow,
} from './bankSync'
import { t as translate, useT } from '../../../../i18n'
import './bankSync.css'

// The bank sync's review list (ADR 2026-11-13): what the bank changed after booking, and rows it
// couldn't book without asking. Nothing here is applied until you choose.

const ACTIONS: Record<BankReview['kind'], { acceptKey: string; dismissKey: string }> = {
  modified: {
    acceptKey: 'automations.datasync.review.action.useBank',
    dismissKey: 'automations.datasync.review.action.keepMine',
  },
  posted: {
    acceptKey: 'automations.datasync.review.action.usePosted',
    dismissKey: 'automations.datasync.review.action.keepMine',
  },
  vanished: {
    acceptKey: 'automations.datasync.review.action.delete',
    dismissKey: 'automations.datasync.review.action.keepIt',
  },
  duplicate: {
    acceptKey: 'automations.datasync.review.action.same',
    dismissKey: 'automations.datasync.review.action.ignore',
  },
  undone: {
    acceptKey: 'automations.datasync.review.action.bookAllAgain',
    dismissKey: 'automations.datasync.review.action.forgetThem',
  },
  transfer_pair: {
    acceptKey: 'automations.datasync.review.action.oneTransfer',
    dismissKey: 'automations.datasync.review.action.keepSeparate',
  },
}

type Decide = (item: BankReview, action: 'accept' | 'dismiss' | 'book', ref?: string) => void

// A long list shows its first few, so the sync's own settings stay in reach below it.
const SHOWN = 3

function money(v: BankRowView): string {
  if (typeof v.amount !== 'number') return ''
  const sign = v.amount > 0 ? '+' : ''
  const amount = `${sign}${fCurrency(Math.abs(v.amount), v.currency ?? '')}`
  const o = v.original_amount
  if (typeof o !== 'number' || !v.original_currency || v.original_currency === v.currency)
    return amount
  return `${amount} (${fCurrency(Math.abs(o), v.original_currency)})`
}

function row(v: BankRowView | null | undefined): string {
  if (!v) return translate('automations.datasync.review.goneFromBook')
  return [v.date ? fDate(v.date) : '', v.description || '', money(v)].filter(Boolean).join(' · ')
}

function headline(item: BankReview): string {
  const d = item.detail
  const bank = item.provider_label || translate('automations.datasync.review.theBank')
  if (item.kind === 'modified') return translate('automations.datasync.review.modified', { bank })
  if (item.kind === 'posted') return translate('automations.datasync.review.posted')
  if (item.kind === 'vanished') return translate('automations.datasync.review.vanished', { bank })
  if (item.kind === 'transfer_pair') return translate('automations.datasync.review.transferPair')
  if (d.undone) return translate('automations.datasync.review.undoneOne')
  return d.reason
    ? translate('automations.datasync.review.alreadyInBook')
    : translate('automations.datasync.review.possibly')
}

export function BankSyncReviews({ provider }: { provider: string | null }) {
  const t = useT()
  const reviews = useBankReviews(provider)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [confirmAll, setConfirmAll] = useState(false)
  // Shown only when there is something to decide, as the budget apps' page does.
  if (reviews.initialLoading) return null
  if (reviews.error && !reviews.data)
    return (
      <ErrorState
        title={t('automations.datasync.review.loadFailed')}
        message={
          reviews.error instanceof Error
            ? reviews.error.message
            : t('automations.datasync.review.tryAgain')
        }
        onRetry={() => void reviews.refresh()}
      />
    )
  const items = reviews.data ?? []
  if (items.length === 0) return null

  const duplicates = items.filter((i) => i.kind === 'duplicate')
  const shown = showAll ? items : items.slice(0, SHOWN)

  // One at a time, as the cards' own buttons: each is checked by the server as it would be alone,
  // and the first refusal stops the rest and says how far it got.
  async function linkAll() {
    setConfirmAll(false)
    setBusy('all')
    setError(null)
    let linked = 0
    try {
      for (const item of duplicates) {
        await bankSyncSend(`/reviews/${item.id}/accept`, 'POST', { updated_at: item.updated_at })
        linked += 1
      }
    } catch (e) {
      const why = e instanceof Error ? e.message : t('automations.datasync.didntWork')
      setError(
        t('automations.datasync.review.linkedSome', {
          linked,
          total: duplicates.length,
          why,
        }),
      )
    } finally {
      setBusy(null)
    }
  }

  async function decide(item: BankReview, action: 'accept' | 'dismiss' | 'book', ref?: string) {
    setBusy(`${item.id}:${action}${ref ? `:${ref}` : ''}`)
    setError(null)
    try {
      await bankSyncSend(`/reviews/${item.id}/${action}`, 'POST', {
        updated_at: item.updated_at,
        ...(ref ? { ref } : {}),
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : t('automations.datasync.didntWork'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="a3-block a3-attention" data-od-id="bank-sync-reviews">
      <div className="a3-block-h">
        {t('automations.datasync.needsReview')}
        <span className="count">{items.length}</span>
      </div>
      <div className="a3-block-note">{t('automations.datasync.review.note')}</div>
      {duplicates.length > 1 && (
        <div className="bs-actions">
          <Button
            size="sm"
            disabled={busy !== null}
            loading={busy === 'all'}
            onClick={() => setConfirmAll(true)}
          >
            {t('automations.datasync.review.sameForAll', { count: duplicates.length })}
          </Button>
        </div>
      )}
      {error && (
        <div className="a3-action-error" role="alert">
          {error}
        </div>
      )}
      <ul className="bs-reviews" aria-label={t('automations.datasync.review.listAria')}>
        {shown.map((item) =>
          item.kind === 'undone' ? (
            <UndoneRun key={item.id} item={item} busy={busy} onDecide={decide} />
          ) : (
            <ReviewRow key={item.id} item={item} busy={busy} onDecide={decide} />
          ),
        )}
      </ul>
      {items.length > SHOWN && (
        <div className="bs-actions">
          <Button size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)}>
            {showAll
              ? t('automations.datasync.review.showFewer')
              : t('automations.datasync.review.showAll', { count: items.length })}
          </Button>
        </div>
      )}
      <ConfirmDialog
        data={
          confirmAll
            ? {
                title: t('automations.datasync.review.linkAllTitle', { count: duplicates.length }),
                body: t('automations.datasync.review.linkAllBody'),
                confirmLabel: t('automations.datasync.review.linkAllConfirm'),
              }
            : null
        }
        onConfirm={() => void linkAll()}
        onCancel={() => setConfirmAll(false)}
      />
    </section>
  )
}

function ReviewRow({
  item,
  busy,
  onDecide,
}: {
  item: BankReview
  busy: string | null
  onDecide: Decide
}) {
  const t = useT()
  const d = item.detail
  const labels = ACTIONS[item.kind]
  const bankSide = item.kind === 'duplicate' || item.kind === 'posted' ? d.row : d.after
  return (
    <li className="bs-review">
      <div className="bs-review-head">{headline(item)}</div>
      <dl className="bs-review-rows">
        {!d.undone && (
          <>
            <dt>{t('automations.datasync.parts.inBook')}</dt>
            <dd>{row(d.current)}</dd>
          </>
        )}
        {item.kind === 'transfer_pair' && (
          <>
            <dt>{t('automations.datasync.review.and')}</dt>
            <dd>{row(d.other)}</dd>
          </>
        )}
        {item.kind !== 'vanished' && item.kind !== 'transfer_pair' && (
          <>
            <dt>{t('automations.datasync.review.fromBank')}</dt>
            <dd>{row(bankSide)}</dd>
            {d.pair && (
              <>
                <dt>{t('automations.datasync.review.and')}</dt>
                <dd>{row(d.pair)}</dd>
              </>
            )}
          </>
        )}
      </dl>
      {d.user_edited && <p className="bs-warn">{t('automations.datasync.review.userEdited')}</p>}
      <div className="bs-actions">
        {!d.undone && (
          <Button
            size="sm"
            variant="primary"
            disabled={busy !== null}
            loading={busy === `${item.id}:accept`}
            onClick={() => onDecide(item, 'accept')}
          >
            {t(labels.acceptKey)}
          </Button>
        )}
        {item.kind === 'duplicate' && (
          <Button
            size="sm"
            variant={d.undone ? 'primary' : undefined}
            disabled={busy !== null}
            loading={busy === `${item.id}:book`}
            onClick={() => onDecide(item, 'book')}
          >
            {d.undone
              ? t('automations.datasync.review.bookAgain')
              : t('automations.datasync.review.bookSeparately')}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          loading={busy === `${item.id}:dismiss`}
          onClick={() => onDecide(item, 'dismiss')}
        >
          {d.undone ? t('automations.datasync.review.dismiss') : t(labels.dismissKey)}
        </Button>
      </div>
    </li>
  )
}

function undoneRow(e: BankUndoneRow): string {
  return e.pair
    ? translate('automations.datasync.review.pairRow', { row: row(e.row), pair: row(e.pair) })
    : row(e.row)
}

// A sync you undid: its rows held back from the next sync as ONE decision, however many there
// are — Book all again, Forget them, or open the list and book one row again.
function UndoneRun({
  item,
  busy,
  onDecide,
}: {
  item: BankReview
  busy: string | null
  onDecide: Decide
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const rows = item.detail.rows ?? []
  const n = rows.length
  const first = rows[0]
  const one = n === 1 && first !== undefined
  const at = item.detail.run_at ? new Date(item.detail.run_at) : null
  const when =
    at && !isNaN(at.getTime())
      ? t('automations.datasync.review.undoneWhen', { date: fDate(at), time: fTime(at) })
      : ''
  const listId = `bs-undone-${item.id}`
  return (
    <li className="bs-review">
      <div className="bs-review-head">
        {one
          ? t('automations.datasync.review.undoneRunOne', { when })
          : t('automations.datasync.review.undoneRunMany', { when, count: n })}
      </div>
      {one ? (
        <dl className="bs-review-rows">
          <dt>{t('automations.datasync.review.fromBank')}</dt>
          <dd>{undoneRow(first)}</dd>
        </dl>
      ) : (
        <>
          <button
            type="button"
            className="bs-undone-toggle"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((v) => !v)}
          >
            {open
              ? t('automations.datasync.review.hideThem')
              : t('automations.datasync.review.showThem', { count: n })}
          </button>
          {open && (
            <ul
              className="bs-undone-rows"
              id={listId}
              aria-label={t('automations.datasync.review.undoneListAria')}
            >
              {rows.map((e) => (
                <li key={e.refs[0]} className="bs-undone-row">
                  <span>{undoneRow(e)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy !== null}
                    loading={busy === `${item.id}:book:${e.refs[0]}`}
                    onClick={() => onDecide(item, 'book', e.refs[0])}
                  >
                    {t('automations.datasync.review.bookAgain')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="bs-actions">
        <Button
          size="sm"
          variant="primary"
          disabled={busy !== null}
          loading={busy === `${item.id}:book`}
          onClick={() => onDecide(item, 'book')}
        >
          {one
            ? t('automations.datasync.review.bookAgain')
            : t('automations.datasync.review.bookAllN', { count: n })}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          loading={busy === `${item.id}:dismiss`}
          onClick={() => onDecide(item, 'dismiss')}
        >
          {one
            ? t('automations.datasync.review.forgetIt')
            : t('automations.datasync.review.action.forgetThem')}
        </Button>
      </div>
    </li>
  )
}
