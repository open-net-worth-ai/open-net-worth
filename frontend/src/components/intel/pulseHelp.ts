// Plain-words help for the pulse strip — what each flag means and how rows are ranked. The
// thresholds mirror backend/services/watch_rules.py (keep them in step when those change).

import { fDate, fPrice, parseDate } from '../../utils/format'
import type { NextEvent, TrendPeriod, WatchPulseRow } from '../../types/watchPulse'
import { t, type MessageKey } from '../../i18n'

/** Each flag's plain-words help — catalog KEYS, translated where they render. */
export const FINDING_HELP: Record<string, MessageKey> = {
  big_move: 'intel.pulse.finding.big_move',
  company_move: 'intel.pulse.finding.company_move',
  market_move: 'intel.pulse.finding.market_move',
  sector_move: 'intel.pulse.finding.sector_move',
  drawdown: 'intel.pulse.finding.drawdown',
  streak: 'intel.pulse.finding.streak',
  momentum: 'intel.pulse.finding.momentum',
  crossed_200d: 'intel.pulse.finding.crossed_200d',
  possible_split: 'intel.pulse.finding.possible_split',
  entered_buy_zone: 'intel.pulse.finding.entered_buy_zone',
  in_buy_zone: 'intel.pulse.finding.in_buy_zone',
  crossed_below_fair_value: 'intel.pulse.finding.crossed_below_fair_value',
  below_fair_value: 'intel.pulse.finding.below_fair_value',
  above_fair_value: 'intel.pulse.finding.above_fair_value',
  breakout: 'intel.pulse.finding.breakout',
  near_high: 'intel.pulse.finding.near_high',
  breakdown: 'intel.pulse.finding.breakdown',
  near_low: 'intel.pulse.finding.near_low',
  discount: 'intel.pulse.finding.discount',
  reclaim_200d: 'intel.pulse.finding.reclaim_200d',
  lost_200d: 'intel.pulse.finding.lost_200d',
  reclaim_50d: 'intel.pulse.finding.reclaim_50d',
  lost_50d: 'intel.pulse.finding.lost_50d',
  volume: 'intel.pulse.finding.volume',
  earnings_soon: 'intel.pulse.finding.earnings_soon',
  alert_near: 'intel.pulse.finding.alert_near',
}

export type PulseSort = 'attention' | 'today' | 'trend' | 'high' | 'earnings'

export const PULSE_SORTS: { value: PulseSort; labelKey: MessageKey }[] = [
  { value: 'attention', labelKey: 'intel.pulse.sort.attention' },
  { value: 'today', labelKey: 'intel.pulse.sort.today' },
  { value: 'trend', labelKey: 'intel.pulse.sort.trend' },
  { value: 'high', labelKey: 'intel.pulse.sort.high' },
  { value: 'earnings', labelKey: 'intel.pulse.sort.earnings' },
]

export function isPulseSort(v: unknown): v is PulseSort {
  return PULSE_SORTS.some((s) => s.value === v)
}

const last = (n: number | null | undefined) => (n == null ? Number.POSITIVE_INFINITY : n)

// Over the trend period shown: the move against the benchmark, else the plain move.
function trendMove(r: WatchPulseRow, period: TrendPeriod): number | null {
  const s = r.trend?.[period]
  if (!s) return null
  return Math.abs(s.vs_bench_pct ?? s.pct)
}

export function sortPulseRows(
  rows: WatchPulseRow[],
  sort: PulseSort,
  period: TrendPeriod = '1M',
): WatchPulseRow[] {
  const copy = [...rows]
  if (sort === 'today') copy.sort((a, b) => Math.abs(b.day_pct ?? 0) - Math.abs(a.day_pct ?? 0))
  if (sort === 'trend')
    copy.sort((a, b) => (trendMove(b, period) ?? -1) - (trendMove(a, period) ?? -1))
  // from_high_pct is ≤ 0 (how far below the high); closest-to-high = smallest distance.
  const gap = (r: WatchPulseRow) => (r.from_high_pct == null ? null : Math.abs(r.from_high_pct))
  if (sort === 'high') copy.sort((a, b) => last(gap(a)) - last(gap(b)))
  const nextIn = (r: WatchPulseRow) => r.next_event?.in_days ?? r.earnings_in_days
  if (sort === 'earnings') copy.sort((a, b) => last(nextIn(a)) - last(nextIn(b)))
  return copy // 'attention' keeps the server's ranking; a TickerDesk floats stories needing a decision first
}

// ── Row cell text ────────────────────────────────────────────────────────────

export function toneColor(n: number | null | undefined): string {
  if (n == null || n === 0) return 'var(--faint)'
  return n > 0 ? 'var(--good)' : 'var(--bad)'
}

// A level short enough to sit either side of the bar: whole units from 1,000 up.
export function fLevel(v: number): string {
  return v >= 1000 ? Math.round(v).toLocaleString() : fPrice(v)
}

/** A magnitude at one decimal under 10, whole from 10 up: "1.2", "18" — decided on the ROUNDED
 *  value, so 9.96 reads "10", never "10.0". */
export function compact1(a: number): string {
  return Math.round(a * 10) / 10 >= 10 ? a.toFixed(0) : a.toFixed(1)
}

/** A signed percent at one decimal under 10, whole from 10 up: "+1.2%", "-18%". A value that
 *  rounds to zero reads "+0.0%" (never "-0.0%"); a missing one reads "—". */
export function pct1(n: number): string {
  if (!Number.isFinite(n)) return '—'
  const shown = compact1(Math.abs(n))
  return (n < 0 && Number(shown) !== 0 ? '-' : '+') + shown + '%'
}

export function nextEventText(e: NextEvent): {
  main: string
  date: string
  soon: boolean
  title: string
} {
  const earnings = e.kind === 'earnings'
  const key =
    e.in_days === 0
      ? earnings
        ? 'intel.pulse.next.earningsToday'
        : 'intel.pulse.next.exDivToday'
      : e.in_days === 1
        ? earnings
          ? 'intel.pulse.next.earningsTomorrow'
          : 'intel.pulse.next.exDivTomorrow'
        : earnings
          ? 'intel.pulse.next.earningsInDays'
          : 'intel.pulse.next.exDivInDays'
  const date = parseDate(e.at) ? fDate(e.at) : ''
  return {
    main: t(key, { days: e.in_days }),
    date,
    soon: e.in_days <= 7,
    title: earnings ? t('intel.pulse.next.earningsTitle') : t('intel.pulse.next.exDivTitle'),
  }
}

const KIND_WORDS: Record<string, MessageKey> = {
  company: 'intel.pulse.move.company',
  market: 'intel.pulse.move.market',
  sector: 'intel.pulse.move.sector',
}

/** The line under today's move: how unusual it is for THIS stock, and what drove it. */
export function moveNote(
  move: WatchPulseRow['move'],
): { text: string; loud: boolean; title: string } | null {
  if (!move || move.z == null) return null
  const a = Math.abs(move.z)
  const usual =
    move.usual_pct != null
      ? ' ' + t('intel.pulse.move.usualPct', { pct: move.usual_pct.toFixed(1) })
      : ''
  if (a < 1.5)
    return {
      text: t('intel.pulse.move.normal'),
      loud: false,
      title: t('intel.pulse.move.normalTitle') + usual,
    }
  const kindKey = move.kind ? KIND_WORDS[move.kind] : undefined
  const kind = a >= 2 && move.kind ? ` · ${kindKey ? t(kindKey) : move.kind}` : ''
  return {
    text: t('intel.pulse.move.timesUsual', { x: compact1(a) }) + kind,
    loud: a >= 2,
    title: t('intel.pulse.move.timesUsualTitle', { x: a.toFixed(1) }) + usual,
  }
}
