// Needs attention — the ONE list of what wants the owner's eye. The Dashboard widget and the
// Lucius home both render it, so a count on one screen is the count on the other (ADR
// 2026-10-14-one-definition-per-fact-across-screens). Every figure and every threshold is the
// server's; this module decides which flags exist and how they read, never what the numbers are.

import { useDataVersion } from '../../../hooks/useDataVersion'
import { fetchJson } from '../../../hooks/serverState'
import { useInvestmentSignals } from '../../../hooks/useInvestmentSignals'
import { useQueryCache } from '../../../state/queryCache'
import type { SignalKind } from '../../../types/investmentSignals'
import { fBase, fBaseWhole, fMonth, fPct } from '../../../utils/format'
import { useAnalytics, useCommitments, useFundingCoverage } from './useWidgetData'
import { useT, type TFunction } from '../../../i18n'

export type AttentionIcon = 'clock' | 'gap' | 'pie' | 'card' | 'cash'

export interface AttentionFlag {
  id: string
  sev: 'hi' | 'md'
  icon: AttentionIcon
  title: string
  desc: string
  nav?: { tab: string }
}

const REVIEW_COUNT_URL = '/api/transactions/recently-added?needs_review=true&limit=1'

const DECISION_TITLE_KEY: Partial<Record<SignalKind, string>> = {
  concentration: 'dashboard.attentionFlags.decision.concentration',
  rebalance: 'dashboard.attentionFlags.decision.rebalance',
  vesting: 'dashboard.attentionFlags.decision.vesting',
}

/** "due in 3 days", "due today", "overdue by 2 days". */
function dueIn(t: TFunction, days: number): string {
  if (days < 0) return t('dashboard.attentionFlags.overdueBy', { count: -days })
  if (days === 0) return t('dashboard.attentionFlags.dueToday')
  if (days === 1) return t('dashboard.attentionFlags.dueTomorrow')
  return t('dashboard.attentionFlags.dueInDays', { days })
}

/** How many ledger transactions are waiting for review (added while the owner was away). */
function useReviewCount(): { count: number; loading: boolean } {
  const version = useDataVersion('ledger')
  const query = useQueryCache<{ total?: number }>(
    REVIEW_COUNT_URL,
    () => fetchJson<{ total?: number }>(REVIEW_COUNT_URL),
    { version },
  )
  return { count: query.data?.total ?? 0, loading: query.initialLoading }
}

export function useAttentionFlags(): { flags: AttentionFlag[]; loading: boolean } {
  const t = useT()
  const { analytics: portfolio, loading } = useAnalytics()
  const { coverage, loading: coverageLoading } = useFundingCoverage()
  const { signals, loading: signalsLoading } = useInvestmentSignals()
  const { overdueCount, overdueTotal, cardsDueSoon, loading: commitmentsLoading } = useCommitments()
  const { count: reviewCount, loading: reviewLoading } = useReviewCount()
  const a = portfolio?.attention

  const flags: AttentionFlag[] = []
  if (coverage?.at_risk) {
    // The figure is the DEEPEST gap to the cash floor in the look-ahead window, so the copy
    // names the low point and the window — the first dip is usually much shallower, and
    // pairing the trough's dollars with the first dip's date read as a different number from
    // the Commitments tab's.
    const firstDip = coverage.earliest_shortfall_date
      ? fMonth(coverage.earliest_shortfall_date, 'short', 'always')
      : null
    const lowest = coverage.lowest_balance_month
      ? fMonth(coverage.lowest_balance_month, 'short', 'always')
      : null
    const timing = [
      firstDip && t('dashboard.attentionFlags.firstDip', { month: firstDip }),
      lowest && lowest !== firstDip && t('dashboard.attentionFlags.bottomsOut', { month: lowest }),
    ]
      .filter(Boolean)
      .join(t('dashboard.attentionFlags.and'))
    flags.push({
      id: 'shortfall',
      sev: 'hi',
      icon: 'gap',
      title: t('dashboard.attentionFlags.shortfallTitle'),
      desc: t('dashboard.attentionFlags.shortfallDesc', {
        short: fBaseWhole(coverage.total_shortfall_base),
        floor: fBase(coverage.low_balance_threshold),
        months: coverage.horizon_months,
        rates: coverage.spans_currencies ? t('dashboard.attentionFlags.shortfallRates') : '',
        timing: timing ? t('dashboard.attentionFlags.shortfallTiming', { timing }) : '',
      }),
      nav: { tab: 'commitments' },
    })
  }
  if (overdueCount > 0) {
    flags.push({
      id: 'overdue',
      sev: 'hi',
      icon: 'clock',
      title: t('dashboard.attentionFlags.overdueTitle', { count: overdueCount }),
      desc:
        overdueTotal > 0
          ? t('dashboard.attentionFlags.overdueDesc', { amount: fBase(overdueTotal) })
          : t('dashboard.attentionFlags.overdueDescNoTotal'),
      nav: { tab: 'commitments' },
    })
  }
  // A card balance alone asks nothing of the owner; a statement about to fall due does. One
  // flag per card whose unpaid statement is due within a week or overdue (server-decided).
  for (const card of cardsDueSoon) {
    const days = card.days_until_due ?? 0
    flags.push({
      id: 'card-bill-' + card.account_id,
      sev: days < 0 ? 'hi' : 'md',
      icon: 'card',
      title: t('dashboard.attentionFlags.cardTitle', {
        card: card.label,
        amount: fBase(card.amount_base),
        due: dueIn(t, days),
      }),
      desc: card.estimated
        ? t('dashboard.attentionFlags.cardEstimated')
        : t('dashboard.attentionFlags.cardOwed'),
      nav: { tab: 'accounts' },
    })
  }
  if (coverage?.over_committed) {
    flags.push({
      id: 'over-earmarked',
      sev: 'md',
      icon: 'cash',
      title: t('dashboard.attentionFlags.overEarmarkedTitle'),
      desc: t('dashboard.attentionFlags.overEarmarkedDesc', {
        earmarked: fBase(coverage.reconciliation.earmarked_base),
        liquid: fBase(coverage.reconciliation.liquid_base),
      }),
    })
  }
  // The open portfolio decisions are the Investments brief's own ("N to decide"): a concentration
  // call, a rebalance, a vest to plan for. This card used to compute a concentration flag of its
  // own and said "All clear" beside the brief's call.
  for (const sig of signals.filter((x) => x.actionable)) {
    flags.push({
      id: 'decision-' + sig.id,
      sev: sig.kind === 'concentration' ? 'hi' : 'md',
      icon: sig.kind === 'concentration' || sig.kind === 'rebalance' ? 'pie' : 'clock',
      title: DECISION_TITLE_KEY[sig.kind] ? t(DECISION_TITLE_KEY[sig.kind]!) : sig.tag,
      desc: sig.narrative,
      nav: { tab: 'investments' },
    })
  }
  if (a?.contingent_flagged) {
    flags.push({
      id: 'contingent',
      sev: 'md',
      icon: 'clock',
      title: t('dashboard.attentionFlags.contingentTitle', { pct: fPct(a.contingent_pct) }),
      desc: t('dashboard.attentionFlags.contingentDesc'),
    })
  }
  if (a?.thin_cash) {
    flags.push({
      id: 'thin-cash',
      sev: 'md',
      icon: 'cash',
      title: t('dashboard.attentionFlags.thinCashTitle'),
      desc:
        a.cash_months != null
          ? t('dashboard.attentionFlags.thinCashDesc', {
              cash: fBase(a.cash_total),
              months: a.cash_months,
            })
          : t('dashboard.attentionFlags.thinCashOnly', { cash: fBase(a.cash_total) }),
    })
  }
  if (reviewCount > 0) {
    flags.push({
      id: 'review',
      sev: 'md',
      icon: 'clock',
      title: t('dashboard.attentionFlags.reviewTitle', { count: reviewCount }),
      desc: t('dashboard.attentionFlags.reviewDesc'),
      nav: { tab: 'accounts' },
    })
  }

  return {
    flags,
    loading: loading || coverageLoading || signalsLoading || commitmentsLoading || reviewLoading,
  }
}
