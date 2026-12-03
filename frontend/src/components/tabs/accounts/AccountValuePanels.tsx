/**
 * The account card, its footer and its notices for an investment or retirement account valued
 * by Brokerage total or Live holdings (ADR 2026-11-10). Every figure is read from the server —
 * the account's holdings, its balance and what a linked connector reported.
 */
import type { ReactNode } from 'react'
import { Button, InfoPopover } from '../../ui'
import { fCur } from './format'
import { getBaseCurrency } from '../../../utils/format'
import type { Account } from './types'
import {
  cardFigures,
  isSyncing,
  isWaiting,
  shortDate,
  smallRemainder,
  valueDate,
} from './valuation'
import type { Valuation } from './valuation'
import { useT, type TFunction } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

const bold = (c: ReactNode) => <b className="mask">{c}</b>

function money(n: number, ccy: string) {
  return fCur(n, ccy, { cents: true })
}

function institution(account: Account, t: TFunction) {
  return account.institution || t('accounts.valuePanels.yourBrokerage')
}

function footerText(account: Account, v: Valuation, t: TFunction): { text: string; warn: boolean } {
  const when = shortDate(valueDate(account))
  const entered = () =>
    when ? t('accounts.valuePanels.enteredOn', { date: when }) : t('accounts.valuePanels.entered')
  if (!isSyncing(v)) {
    if (v.sync?.total != null && v.sync.status !== 'kept')
      return {
        text: t('accounts.valuePanels.lastTotal', { provider: v.provider, date: when }),
        warn: true,
      }
    return { text: entered(), warn: false }
  }
  const status = v.sync?.status
  if (status === 'waiting')
    return { text: t('accounts.valuePanels.waitingFirst', { provider: v.provider }), warn: false }
  if (status === 'kept')
    return {
      text: when
        ? t('accounts.valuePanels.keptOn', { date: when })
        : t('accounts.valuePanels.kept'),
      warn: false,
    }
  const warn = status !== 'fresh'
  // No total applied yet (the first one was held back, or couldn't be read): nothing synced.
  if (v.sync?.total == null) return { text: entered(), warn }
  return {
    text: when
      ? t('accounts.valuePanels.syncedOn', { provider: v.provider, date: when })
      : t('accounts.valuePanels.synced', { provider: v.provider }),
    warn,
  }
}

export function AccountValueFooter({ account }: { account: Account }) {
  const t = useT()
  const v = account.valuation as Valuation
  const f = footerText(account, v, t)
  return (
    <span className="acct-recon-stat acct-src-stat" role="status">
      <span className={'acct-src-dot' + (f.warn ? ' acct-src-dot--warn' : '')} aria-hidden="true" />
      {f.text}
    </span>
  )
}

interface CardProps {
  account: Account
  onAddHolding: () => void
  onSwitch: () => void
}

/** The Account value card. A Brokerage total account with no holdings shows its total alone;
 *  once it holds something, the equation tracked + untracked = total. */
export function AccountValueCard({ account, onAddHolding, onSwitch }: CardProps) {
  const t = useT()
  const v = account.valuation as Valuation
  const byTotal = v.source === 'total'
  const f = cardFigures(account)
  const waiting = isWaiting(v)
  const ccy = f.ccy

  let side: ReactNode = null
  if (byTotal && !waiting && smallRemainder(account)) {
    side = (
      <div className="acct-src-side">
        <span>
          <Trans
            k="accounts.valuePanels.smallRemainder"
            values={{ amount: bold(money(f.untracked, ccy)) }}
          />
        </span>
        <Button size="sm" variant="secondary" onClick={onSwitch}>
          {t('accounts.valuePanels.switch')}
        </Button>
      </div>
    )
  } else if (byTotal && !waiting) {
    side = (
      <div className="acct-src-side">
        {f.tracked === 0 && <span>{t('accounts.valuePanels.addHoldingsHint')}</span>}
        <Button size="sm" variant="secondary" onClick={onAddHolding}>
          {t('accounts.valuePanels.addHolding')}
        </Button>
      </div>
    )
  }

  return (
    <>
      <div className="acct-bal-k">
        {t('accounts.valuePanels.accountValue')}
        {byTotal && (
          <InfoPopover
            width={300}
            label={t('accounts.valuePanels.termsLabel')}
            text={
              <span className="acct-bal-terms">
                <span>
                  {isSyncing(v) ? (
                    <Trans
                      k="accounts.valuePanels.termTotalSynced"
                      values={{ b: (c) => <b>{c}</b>, provider: v.provider }}
                    />
                  ) : (
                    <Trans
                      k="accounts.valuePanels.termTotalEntered"
                      values={{ b: (c) => <b>{c}</b> }}
                    />
                  )}
                </span>
                {f.tracked > 0 && (
                  <>
                    <span>
                      <Trans
                        k="accounts.valuePanels.termTracked"
                        values={{ b: (c) => <b>{c}</b> }}
                      />
                    </span>
                    <span>
                      <Trans
                        k="accounts.valuePanels.termUntracked"
                        values={{ b: (c) => <b>{c}</b> }}
                      />
                    </span>
                    {isSyncing(v) && (
                      <span>{t('accounts.valuePanels.termDrift', { provider: v.provider })}</span>
                    )}
                  </>
                )}
              </span>
            }
          />
        )}
      </div>
      <div className="acct-src-top">
        {waiting ? (
          <div className="acct-bal-fig work acct-src-one acct-src-wait">—</div>
        ) : f.tracked > 0 || !byTotal ? (
          <div className="acct-bal-breakdown">
            <div className="acct-bal-part">
              <div className="acct-bal-fig mask">{money(f.tracked, ccy)}</div>
              <div className="acct-bal-lbl">
                {byTotal
                  ? t('accounts.valuePanels.trackedHoldings')
                  : t('accounts.valuePanels.holdings')}
              </div>
            </div>
            <div className="acct-bal-grp">
              <span className="acct-bal-op">+</span>
              <div className="acct-bal-part">
                <div className={'acct-bal-fig mask' + (f.untracked < 0 ? ' neg' : '')}>
                  {money(f.untracked, ccy)}
                </div>
                <div className="acct-bal-lbl">
                  {byTotal
                    ? t('accounts.valuePanels.untrackedHoldings')
                    : t('accounts.valuePanels.cash')}
                </div>
              </div>
            </div>
            <div className="acct-bal-grp">
              <span className="acct-bal-op">=</span>
              <div className="acct-bal-part">
                <div className="acct-bal-fig work mask">{money(f.total, ccy)}</div>
                <div className="acct-bal-lbl">{t('accounts.valuePanels.totalValue')}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="acct-src-one">
            <div className="acct-bal-fig work mask">{money(f.total, ccy)}</div>
            <div className="acct-bal-lbl">{t('accounts.valuePanels.totalValue')}</div>
          </div>
        )}
        {side}
      </div>
    </>
  )
}

/** Holdings are priced from market data and the brokerage's total from its own last update, so
 *  they never match exactly. Only a gap this large (likely a missing holding) is worth a word. */
const LARGE_GAP = 0.1

interface NoticeProps {
  account: Account
  onOpenConnector: () => void
  onEdit: () => void
  onReviewHoldings: () => void
  onConfirmHeld: (accept: boolean) => void
}

export function AccountValueNotice(props: NoticeProps) {
  const t = useT()
  const found = noticeFor(props, t)
  if (!found) return null
  return (
    <div className="acct-alert" role="status">
      <span className="mark">●</span>
      <span className="grow">{found.body}</span>
      {found.actions && <span className="acct-alert-actions">{found.actions}</span>}
    </div>
  )
}

function noticeFor(
  { account, onOpenConnector, onEdit, onReviewHoldings, onConfirmHeld }: NoticeProps,
  t: TFunction,
): { body: ReactNode; actions?: ReactNode } | null {
  const v = account.valuation as Valuation
  const s = v.sync
  const ccy = account.currency
  const name = institution(account, t)
  const f = cardFigures(account)
  const keep = money(v.totalNative ?? f.total, v.totalNative != null ? ccy : f.ccy)
  const when = shortDate(valueDate(account))
  const open = (
    <Button size="sm" variant="secondary" onClick={onOpenConnector}>
      {t('accounts.valuePanels.openProvider', { provider: v.provider })}
    </Button>
  )
  if (v.source === 'total' && s && v.linkStatus !== 'connected') {
    const paused = v.linkStatus === 'paused'
    return {
      body: (
        <Trans
          k={paused ? 'accounts.valuePanels.linkPaused' : 'accounts.valuePanels.linkRemoved'}
          values={{ provider: v.provider, amount: bold(keep) }}
        />
      ),
      actions: open,
    }
  }
  if (v.source === 'total' && s?.status === 'held_back' && s.held_total != null) {
    const held = money(s.held_total, ccy)
    return {
      body: <Trans k="accounts.valuePanels.heldBack" values={{ name, amount: bold(held) }} />,
      actions: (
        <>
          <Button size="sm" variant="primary" onClick={() => onConfirmHeld(false)}>
            {t('accounts.valuePanels.keep', { amount: keep })}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onConfirmHeld(true)}>
            {t('accounts.valuePanels.use', { amount: held })}
          </Button>
        </>
      ),
    }
  }
  if (v.source === 'total' && s?.status === 'reconnect') {
    return {
      body: (
        <Trans
          k={when ? 'accounts.valuePanels.reconnectSince' : 'accounts.valuePanels.reconnectBody'}
          values={{ name, amount: bold(keep), date: when }}
        />
      ),
      actions: (
        <Button size="sm" variant="secondary" onClick={onOpenConnector}>
          {t('accounts.valuePanels.reconnect')}
        </Button>
      ),
    }
  }
  if (v.source === 'total' && s?.status === 'currency_mismatch') {
    return {
      body: (
        <>
          {t('accounts.valuePanels.currencyMismatch', {
            name,
            reported: s.reported_currency || t('accounts.valuePanels.anotherCurrency'),
            currency: ccy,
          })}
        </>
      ),
      actions: (
        <Button size="sm" variant="secondary" onClick={onEdit}>
          {t('accounts.valuePanels.editAccount')}
        </Button>
      ),
    }
  }
  if (v.source === 'total' && s && ['error', 'no_balance', 'not_found'].includes(s.status)) {
    const why =
      s.status === 'not_found'
        ? 'accounts.valuePanels.notFound'
        : s.status === 'no_balance'
          ? 'accounts.valuePanels.noBalance'
          : 'accounts.valuePanels.readError'
    return {
      body: <Trans k={why} values={{ provider: v.provider, amount: bold(keep) }} />,
      actions: open,
    }
  }
  if (v.source === 'total' && s?.status === 'stale') {
    return {
      body: <>{t('accounts.valuePanels.stale', { name, date: when })}</>,
      actions: open,
    }
  }
  if (
    v.source === 'holdings' &&
    s?.status === 'compare' &&
    s.reported_total != null &&
    v.siblings.length === 0 &&
    ccy === getBaseCurrency() // the reported figure is native; the holdings are in base
  ) {
    const mine = account.holdingsBase + account.balanceBase
    if (Math.abs(s.reported_total - mine) > Math.abs(s.reported_total) * LARGE_GAP) {
      return {
        body: (
          <Trans
            k={
              s.reported_total > mine
                ? 'accounts.valuePanels.gapMissing'
                : 'accounts.valuePanels.gapTwice'
            }
            values={{
              name,
              reported: bold(money(s.reported_total, ccy)),
              mine: bold(money(mine, f.ccy)),
            }}
          />
        ),
        actions: (
          <Button size="sm" variant="secondary" onClick={onReviewHoldings}>
            {t('accounts.valuePanels.reviewHoldings')}
          </Button>
        ),
      }
    }
  }
  if (v.source === 'total' && f.tracked > 0 && f.untracked < 0) {
    return {
      body: (
        <Trans
          k="accounts.valuePanels.overTotal"
          values={{
            tracked: bold(money(f.tracked, f.ccy)),
            over: bold(money(-f.untracked, f.ccy)),
            total: bold(money(f.total, f.ccy)),
          }}
        />
      ),
      actions: (
        <Button size="sm" variant="secondary" onClick={onReviewHoldings}>
          {t('accounts.valuePanels.reviewHoldings')}
        </Button>
      ),
    }
  }
  return null
}
