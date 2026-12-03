import { useState, type ReactNode } from 'react'
import { fDate } from '../../../utils/format'
import { Ic, Spark, I_CHECK, I_WARN } from './importIcons'
import { useT, type TFunction } from '../../../i18n'

export interface BookedResult {
  created: number
  merged?: number
  duplicates: number
  skipped: number
  accounts: number
  transfers?: number
  batchId?: string | null
  /** Linked entries that were already waiting for review — a link doesn't clear the flag. */
  linkedNeedsReview?: number
  deleted?: number
  /** Rows the user (or a default) left out in the review — the "leave out N" it showed. */
  leftOut?: number
  /** Rows the reader skipped from the file; never a decision of the user's. */
  unreadable?: number
}

export interface UndoOutcome {
  deleted: number
  unmerged: number
  /** Ledger entries the import had deleted, brought back. */
  restored?: number
}

export interface BookedScreenProps {
  result: BookedResult
  filename: string
  /** "Account · period · N rows" under the title — already joined by the caller. */
  context: string
  deleteErrors: Array<{ id: string; error: string }>
  refusedDuplicates: Array<{ date?: string | null; description?: string | null }>
  taught: boolean
  reviewMarkState: 'idle' | 'pending' | 'done'
  reviewMarkError: string
  onMarkAllReviewed?: () => void
  onViewInRegister?: () => void
  onUndo?: (batchId: string) => Promise<UndoOutcome>
  onReviewAgain: () => void
  onImportAnother: () => void
  onDone: () => void
}

/** "A" or "A and B" — the review line names one or two kinds of rows. */
const joinAnd = (t: TFunction, items: string[]) =>
  items.length === 2 ? t('accounts.booked.and', { a: items[0]!, b: items[1]! }) : (items[0] ?? '')

type UndoState = 'idle' | 'confirm' | 'pending' | 'error'

export function BookedScreen(p: BookedScreenProps) {
  const t = useT()
  const [undo, setUndo] = useState<UndoState>('idle')
  const [undoError, setUndoError] = useState('')
  const [undone, setUndone] = useState<UndoOutcome | null>(null)
  const r = p.result
  const linked = r.merged ?? 0
  const transfers = r.transfers ?? 0
  const batchId = r.batchId
  const linkedToReview = r.linkedNeedsReview ?? 0
  const toReview = [
    r.created > 0 ? t('accounts.booked.newRows', { count: r.created }) : '',
    linkedToReview > 0 ? t('accounts.booked.linkedEntries', { count: linkedToReview }) : '',
  ].filter(Boolean)
  const reviewItems = joinAnd(t, toReview)

  async function runUndo() {
    if (!batchId || !p.onUndo) return
    setUndo('pending')
    setUndoError('')
    try {
      setUndone(await p.onUndo(batchId))
    } catch (e) {
      setUndo('error')
      setUndoError(e instanceof Error && e.message ? e.message : t('accounts.booked.undoFailed'))
    }
  }

  if (undone) return <UndoneScreen {...p} undone={undone} />

  return (
    <div className="imp3-booked">
      <div className="imp3-booked-head">
        <span className="imp3-booked-ic">
          <Ic d={I_CHECK} size={16} sw={2.6} />
        </span>
        <div className="imp3-booked-titles">
          <div className="imp3-booked-t">
            {t('accounts.booked.title', { filename: p.filename })}
          </div>
          {p.context && <div className="imp3-booked-sub">{p.context}</div>}
        </div>
      </div>

      <div className="imp3-booked-stats">
        <Stat
          n={r.created}
          label={t('accounts.booked.statAdded')}
          sub={transfers > 0 ? t('accounts.booked.statAsTransfers', { count: transfers }) : ''}
        />
        <Stat
          n={linked}
          label={t('accounts.booked.statLinked')}
          sub={t('accounts.booked.statLinkedSub')}
        />
        <Stat
          n={r.leftOut ?? r.skipped}
          label={t('accounts.booked.statLeftOut')}
          sub={t('accounts.booked.statLeftOutSub')}
        />
      </div>

      <div className="imp3-booked-lines">
        {(r.unreadable ?? 0) > 0 && (
          <div className="imp3-booked-line">
            <span className="imp3-booked-bullet" aria-hidden="true" />
            <span>{t('accounts.booked.unreadable', { count: r.unreadable ?? 0 })}</span>
          </div>
        )}
        {r.duplicates > 0 && (
          <div className="imp3-booked-line">
            <span className="imp3-booked-bullet" aria-hidden="true" />
            <span>{t('accounts.booked.duplicates', { count: r.duplicates })}</span>
          </div>
        )}
        {(r.deleted ?? 0) > 0 && (
          <div className="imp3-booked-line">
            <span className="imp3-booked-bullet" aria-hidden="true" />
            <span>{t('accounts.booked.deleted', { count: r.deleted ?? 0 })}</span>
          </div>
        )}
        {p.refusedDuplicates.length > 0 && (
          <WarnLine>
            {t('accounts.booked.refused', {
              count: p.refusedDuplicates.length,
              rows: p.refusedDuplicates
                .map(
                  (d) =>
                    `${d.date ? fDate(d.date, 'short', 'always') : ''} ${d.description ?? ''}`.trim() ||
                    t('accounts.booked.unnamedRow'),
                )
                .join('; '),
            })}
          </WarnLine>
        )}
        {p.deleteErrors.length > 0 && (
          <WarnLine>
            {t('accounts.booked.deleteErrors', {
              count: p.deleteErrors.length,
              errors: p.deleteErrors.map((e) => e.error).join('; '),
            })}
          </WarnLine>
        )}
        {toReview.length > 0 && batchId && p.onMarkAllReviewed && (
          <div className="imp3-booked-line review">
            {p.reviewMarkState === 'done' ? (
              <span className="imp3-booked-good">
                ✓ {t('accounts.booked.markedReviewed', { items: reviewItems })}
              </span>
            ) : (
              <>
                <span>
                  {t('accounts.booked.needsReview', {
                    items: reviewItems,
                    count: r.created + linkedToReview,
                  })}
                </span>
                <button
                  type="button"
                  className="imp3-done-review-btn"
                  disabled={p.reviewMarkState === 'pending'}
                  onClick={p.onMarkAllReviewed}
                >
                  {p.reviewMarkState === 'pending'
                    ? t('accounts.booked.marking')
                    : t('accounts.booked.markAllReviewed')}
                </button>
              </>
            )}
          </div>
        )}
        {p.taught && (
          <div className="imp3-booked-line lucius">
            <Spark size={14} />
            <span>{t('accounts.booked.taught')}</span>
          </div>
        )}
        {p.reviewMarkError && <div className="imp3-done-err">{p.reviewMarkError}</div>}
      </div>

      {(undo === 'confirm' || undo === 'pending' || undo === 'error') && (
        <div className="imp3-undo" role="alertdialog" aria-label={t('accounts.booked.undoTitle')}>
          <div className="imp3-undo-t">{t('accounts.booked.undoTitle')}</div>
          <div className="imp3-undo-d">
            {linked > 0
              ? t('accounts.booked.undoBodyLinked', { count: r.created, linked })
              : t('accounts.booked.undoBody', { count: r.created })}
            {(r.deleted ?? 0) > 0 &&
              ' ' + t('accounts.booked.undoDeletedBack', { count: r.deleted ?? 0 })}
          </div>
          {undo === 'error' && <div className="imp3-done-err">{undoError}</div>}
          <div className="imp3-undo-acts">
            <button
              type="button"
              className="imp3-btn2"
              disabled={undo === 'pending'}
              onClick={() => setUndo('idle')}
            >
              {t('accounts.booked.keepIt')}
            </button>
            <button
              type="button"
              className="imp3-undo-go"
              disabled={undo === 'pending'}
              onClick={runUndo}
            >
              {undo === 'pending' ? t('accounts.booked.undoing') : t('accounts.booked.undoImport')}
            </button>
          </div>
        </div>
      )}

      <div className="imp3-booked-foot">
        <div className="imp3-booked-foot-l">
          {batchId && p.onUndo && undo === 'idle' && (
            <button type="button" className="imp3-undo-btn" onClick={() => setUndo('confirm')}>
              {t('accounts.booked.undoImport')}
            </button>
          )}
          <button type="button" className="imp3-done-another" onClick={p.onImportAnother}>
            {t('accounts.booked.importAnother')}
          </button>
        </div>
        <div className="imp3-booked-foot-r">
          {batchId && p.onViewInRegister && (
            <button type="button" className="imp3-btn2" onClick={p.onViewInRegister}>
              {t('accounts.booked.viewInRegister')}
            </button>
          )}
          <button type="button" className="imp3-lubtn" onClick={p.onDone}>
            {t('accounts.booked.done')}
          </button>
        </div>
      </div>
    </div>
  )
}

function Stat({ n, label, sub }: { n: number; label: string; sub: string }) {
  return (
    <div className="imp3-booked-stat">
      <div className="imp3-booked-n">{n}</div>
      <div className="imp3-booked-l">{label}</div>
      <div className="imp3-booked-s">{sub || ' '}</div>
    </div>
  )
}

function WarnLine({ children }: { children: ReactNode }) {
  return (
    <div className="imp3-booked-line warn">
      <Ic d={I_WARN} size={14} />
      <span>{children}</span>
    </div>
  )
}

function UndoneScreen(p: BookedScreenProps & { undone: UndoOutcome }) {
  const t = useT()
  const { deleted, unmerged, restored = 0 } = p.undone
  const parts = [t('accounts.booked.undoneRemoved', { count: deleted })]
  if (unmerged > 0) parts.push(t('accounts.booked.undoneRestored', { count: unmerged }))
  if (restored > 0) parts.push(t('accounts.booked.undoneBack', { count: restored }))
  return (
    <div className="imp3-booked">
      <div className="imp3-booked-head">
        <span className="imp3-booked-ic undone">
          <Ic d={I_CHECK} size={16} sw={2.6} />
        </span>
        <div className="imp3-booked-titles">
          <div className="imp3-booked-t">{t('accounts.booked.undoneTitle')}</div>
          <div className="imp3-booked-sub">
            {t('accounts.booked.undoneSub', { parts: parts.join(' · '), filename: p.filename })}
          </div>
        </div>
      </div>
      <div className="imp3-booked-foot">
        <div className="imp3-booked-foot-l" />
        <div className="imp3-booked-foot-r">
          <button type="button" className="imp3-btn2" onClick={p.onDone}>
            {t('accounts.booked.done')}
          </button>
          <button type="button" className="imp3-lubtn" onClick={p.onReviewAgain}>
            {t('accounts.booked.reviewAgain')}
          </button>
        </div>
      </div>
    </div>
  )
}
