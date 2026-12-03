// A Brokerage total account's holdings not entered yet (flag allow_brokerage_total_valuation, ADR
// 2026-11-10 amendment 2). Invested, in no known class — so the server keeps it out of the
// book's weights, concentration, today's move and the rebalance trades, and reports it as
// `untracked_excluded`. These pieces SAY what was left out; they compute nothing.

import type { UntrackedExcluded } from '../../../types/aggregates'
import { ASSET_CLASS_COLOR } from '../../../utils/constants'
import { fBase } from '../../../utils/format'
import { Money } from '../../ui/Money'
import { untrackedWhere } from './untracked'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

/** The allocation's "Not broken down" slice: its share of everything invested. The class bars
 *  above it stay shares of the broken-down holdings, which is what targets are set against. */
export function UntrackedSlice({ u }: { u: UntrackedExcluded }) {
  const t = useT()
  const pct = Math.round(u.pct_of_invested)
  return (
    <div className="mk-atl-untracked" data-testid="untracked-slice">
      <div className="mk-atl-top">
        <span className="mk-atl-dot" style={{ background: ASSET_CLASS_COLOR.untracked_holdings }} />
        <span className="mk-atl-nm">{t('investments.untrackedHoldings.notBrokenDown')}</span>
        <Money className="mk-atl-cur">{`${pct}%`}</Money>
      </div>
      <div className="mk-atl-track">
        <div
          className="mk-atl-fill mk-atl-fill--untracked"
          style={{ width: Math.min(pct, 100) + '%' }}
        />
      </div>
      <div className="mk-atl-untracked-sub">
        <Trans
          k="investments.untrackedHoldings.sliceSub"
          values={{
            amount: <Money>{fBase(u.total)}</Money>,
            where: untrackedWhere(u),
            count: u.accounts.length,
          }}
        />
      </div>
    </div>
  )
}

/** One line under a card: "$4,980.00 at Old 401(k) isn't broken into holdings — add holdings
 *  to rebalance it." */
export function UntrackedNote({
  u,
  action,
}: {
  u: UntrackedExcluded
  /** What the card would do with the holdings once they are entered. */
  action: 'rebalance' | 'concentration'
}) {
  return (
    <div className="mk-untracked-note" data-testid="untracked-note">
      <Trans
        k={
          action === 'rebalance'
            ? 'investments.untrackedHoldings.noteRebalance'
            : 'investments.untrackedHoldings.noteConcentration'
        }
        values={{ amount: <Money>{fBase(u.total)}</Money>, where: untrackedWhere(u) }}
      />
    </div>
  )
}
