import { fDate } from '../../utils/format'
import { amountInAccount, type FundingAccount, type LotCashRow } from './cashHints'
import { useT } from '../../i18n'

interface LotFundingHintProps {
  /** The chosen "Deduct from" account; undefined while accounts load. */
  account: FundingAccount | undefined
  /** '' for "Don't deduct". */
  accountId: string
  /** Quantity × unit cost + fees, in the lot's currency. */
  gross: number
  costCcy: string
  acquiredAt: string
  /** The row the lot is linked to now, once it has loaded. */
  cashRow: LotCashRow | null
  /** The lot's gross as saved, which the linked row was booked for. */
  savedGross: number | null
  /** The user changed the account on a lot that has a purchase row. */
  removing: boolean
  fx: Record<string, number>
}

/** The line under the lot form's "Deduct from" select: what saving does to the account's cash. */
export function LotFundingHint(props: LotFundingHintProps) {
  const t = useT()
  const { account, gross, acquiredAt, cashRow, removing } = props
  // Corrections leave a transfer the user made of the purchase alone, and so does
  // "Don't deduct": the lot just stops pointing at it (services/lots._release_cash_row).
  if (cashRow?.kind === 'transfer') {
    return (
      <span className="disposal-deposit-hint muted">{t('shared.lotFunding.cashIsTransfer')}</span>
    )
  }
  if (!props.accountId) {
    return removing ? (
      <span className="disposal-warn">{t('shared.lotFunding.removesPurchase')}</span>
    ) : (
      <span className="disposal-deposit-hint muted">{t('shared.lotFunding.notLinked')}</span>
    )
  }
  if (!account || !(gross > 0)) return null
  const amount = amountInAccount({
    account,
    accountId: props.accountId,
    amount: gross,
    ccy: props.costCcy,
    leg: cashRow
      ? {
          accountId: cashRow.from_account_id,
          amount: cashRow.from_amount,
          currency: cashRow.from_currency,
        }
      : null,
    savedAmount: props.savedGross,
    fx: props.fx,
  })
  const start = account.initial_balance_date || ''
  if (start && acquiredAt && acquiredAt < start) {
    return (
      <span className="disposal-deposit-hint muted">
        {t('shared.lotFunding.beforeStart', {
          amount,
          account: account.name,
          start: fDate(start, 'short', 'always'),
        })}
      </span>
    )
  }
  return (
    <span className="disposal-deposit-hint muted">
      {t('shared.lotFunding.willBeDeducted', { amount, account: account.name })}
    </span>
  )
}
