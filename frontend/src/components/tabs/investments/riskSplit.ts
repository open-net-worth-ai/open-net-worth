import { t } from '../../../i18n'

/** How much of a name is held directly and inside which funds (flag `fund_lookthrough`).
 *  Every figure is the server's (`investments_book._with_fund_holdings`, funds largest first);
 *  this only words it. */
export interface RiskSplit {
  directPct: number
  funds: Array<{ symbol: string; pct: number }>
}

/** Funds named on the line; the rest fold into "+N more". The tooltip lists every one. */
const SHOWN_FUNDS = 2

const pct1 = (n: number) => `${n.toFixed(1)}%`

/** "19.6% direct · 3.6% via ACMI · 2.6% via ACMQ · +3 more 5.2%", or for a name held only
 *  through funds "all via funds: 3.7% ACMI · 2.7% ACMQ". */
export function splitLine(s: RiskSplit): string {
  const shown = s.funds.slice(0, SHOWN_FUNDS)
  const rest = s.funds.slice(SHOWN_FUNDS)
  const direct = s.directPct >= 0.05
  const parts = [
    ...(direct ? [t('investments.riskSplit.direct', { pct: pct1(s.directPct) })] : []),
    ...shown.map((f) =>
      direct
        ? t('investments.riskSplit.via', { pct: pct1(f.pct), fund: f.symbol })
        : `${pct1(f.pct)} ${f.symbol}`,
    ),
  ]
  if (rest.length)
    parts.push(
      t('investments.riskSplit.more', {
        count: rest.length,
        pct: pct1(rest.reduce((sum, f) => sum + f.pct, 0)),
      }),
    )
  return direct
    ? parts.join(' · ')
    : t('investments.riskSplit.allViaFunds', { parts: parts.join(' · ') })
}

/** Every fund, one per line — the tooltip behind a capped line. */
export function splitDetail(s: RiskSplit): string {
  return [
    ...(s.directPct >= 0.05
      ? [t('investments.riskSplit.heldDirectly', { pct: pct1(s.directPct) })]
      : []),
    ...s.funds.map((f) => t('investments.riskSplit.inside', { pct: pct1(f.pct), fund: f.symbol })),
    t('investments.riskSplit.countedFrom'),
  ].join('\n')
}
