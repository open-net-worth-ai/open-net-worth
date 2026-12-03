/**
 * ReviewStrip.tsx — "N to review · Start review", the line under the balances on the Accounts
 * header and the All-accounts overview.
 */

import { ArrowLeftRight, WalletCards } from '../../../ui/icons'
import { useT } from '../../../i18n'

export function ReviewStrip({
  count,
  onReview,
  onStartReview,
}: {
  count: number
  onReview: () => void
  onStartReview: () => void
}) {
  const t = useT()
  if (count <= 0) return null
  return (
    <span className="acct-recon-review">
      <button
        type="button"
        className="acct-recon-count as-btn"
        onClick={onReview}
        title={t('accounts.reviewStrip.showTitle')}
      >
        <span className="acct-recon-count-dot" aria-hidden="true" />
        {t('accounts.reviewStrip.toReview', { count })}
      </button>
      <button
        type="button"
        className="acct-recon-start as-btn"
        onClick={onStartReview}
        title={t('accounts.reviewStrip.startTitle')}
      >
        <WalletCards size={13} aria-hidden="true" />
        {t('accounts.reviewStrip.start')}
      </button>
    </span>
  )
}

/** The txn count at the end of the line. Its icon keeps it from reading as a stray number when it
 *  is alone on its row — a phone with nothing to review (owner, 2026-10-26). */
export function TxnCount({ count }: { count: number }) {
  const t = useT()
  return (
    <span className="acct-recon-stat muted acct-recon-txns">
      <ArrowLeftRight size={13} aria-hidden="true" />
      {t('accounts.reviewStrip.txns', { count })}
    </span>
  )
}
