// The Watchlist pulse's brief, written from the same rows the list shows (no LLM — like the
// Holdings brief's own text): the day's most unusual move, what's scheduled this week, and who is
// furthest ahead of / behind its comparison over the period on screen. How much of that it says
// follows the user's brief verbosity (Settings › Intelligence): 1 the loudest move only, 2 adds
// the next event, 3 (default) adds the period's best/worst in about two lines, 4 adds every event
// this week and the up/down/flagged counts. Level 5 is Lucius's narrative (useWatchBrief), which
// falls back to level 4 while it loads.

import { compact1, pct1 } from './pulseHelp'
import type { NextEvent, TrendPeriod, WatchPulseRow } from '../../types/watchPulse'
import { t, type MessageKey } from '../../i18n'

const MAX_LEN = 220 // ≈ two lines of the brief at desktop width
const DETAILED_MAX_LEN = 420 // ≈ three to four lines

export type BriefLevel = 1 | 2 | 3 | 4 | 5

const PERIOD_PHRASE: Record<TrendPeriod, MessageKey> = {
  '1M': 'intel.brief.watch.period.1M',
  '3M': 'intel.brief.watch.period.3M',
  '1Y': 'intel.brief.watch.period.1Y',
}

const DRIVER: Record<string, MessageKey> = {
  company: 'intel.brief.watch.driver.company',
  sector: 'intel.brief.watch.driver.sector',
  market: 'intel.brief.watch.driver.market',
}

function today(rows: WatchPulseRow[], listName?: string | null, headline = false): string | null {
  const priced = rows.filter((r) => r.day_pct != null)
  if (!priced.length) return null
  const loud = priced
    .filter((r) => r.move?.z != null && Math.abs(r.move.z) >= 2)
    .sort((a, b) => Math.abs(b.move!.z!) - Math.abs(a.move!.z!))[0]
  if (loud) {
    const d = loud.day_pct!
    const driver = loud.move?.kind ? DRIVER[loud.move.kind] : undefined
    const why = driver ? `, ${t(driver)}` : ''
    return t(d >= 0 ? 'intel.brief.watch.loudRose' : 'intel.brief.watch.loudFell', {
      sym: loud.ticker,
      pct: Math.abs(d).toFixed(1),
      x: compact1(Math.abs(loud.move!.z!)),
      why,
    })
  }
  const n = priced.length
  const names = listName
    ? t('intel.brief.watch.namesOnList', { count: n, list: listName })
    : t('intel.brief.watch.namesWatched', { count: n })
  const top = [...priced].sort((a, b) => Math.abs(b.day_pct!) - Math.abs(a.day_pct!))[0]!
  if (Math.abs(top.day_pct!) < 0.05) return t('intel.brief.watch.quiet', { names })
  if (headline)
    return t('intel.brief.watch.movedMost', { sym: top.ticker, pct: pct1(top.day_pct!) })
  return t('intel.brief.watch.normal', { names, sym: top.ticker, pct: pct1(top.day_pct!) })
}

function when(days: number): string {
  return days === 0
    ? t('intel.brief.watch.today')
    : days === 1
      ? t('intel.brief.watch.tomorrow')
      : t('intel.brief.watch.inDays', { count: days })
}

function coming(rows: WatchPulseRow[], limit = 2): string | null {
  const soon = rows
    .filter((r): r is WatchPulseRow & { next_event: NextEvent } => !!r.next_event)
    .filter((r) => r.next_event.in_days <= 7)
    .sort((a, b) => a.next_event.in_days - b.next_event.in_days)
  const [first, ...rest] = soon
  if (!first) return null
  const e = first.next_event
  let line = t(
    e.kind === 'earnings' ? 'intel.brief.watch.reportsEarnings' : 'intel.brief.watch.goesExDiv',
    { sym: first.ticker, when: when(e.in_days) },
  )
  if (rest.length && limit > 0) {
    const named = rest
      .slice(0, limit)
      .map((r) =>
        t(
          r.next_event.kind === 'earnings'
            ? 'intel.brief.watch.namedEarnings'
            : 'intel.brief.watch.namedExDiv',
          { sym: r.ticker },
        ),
      )
    const more = rest.length - named.length
    line += t('intel.brief.watch.alsoThisWeek', { names: named.join(', ') })
    if (more > 0) line += t('intel.brief.watch.andMore', { count: more })
  }
  return `${line}.`
}

function trend(rows: WatchPulseRow[], period: TrendPeriod, benchSymbol?: string | null) {
  const gaps = rows
    .map((r) => ({ r, gap: r.trend?.[period]?.vs_bench_pct }))
    .filter((x): x is { r: WatchPulseRow; gap: number } => x.gap != null)
    .sort((a, b) => b.gap - a.gap)
  if (!gaps.length) return null
  const vs = (x: { r: WatchPulseRow; gap: number }) =>
    t('intel.brief.watch.vs', {
      pct: pct1(x.gap),
      cmp: x.r.compare?.symbol || benchSymbol || t('intel.brief.watch.itsComparison'),
    })
  const best = gaps[0]!
  const worst = gaps[gaps.length - 1]!
  const span = t(PERIOD_PHRASE[period])
  if (gaps.length === 1)
    return t('intel.brief.watch.trendOne', { span, sym: best.r.ticker, vs: vs(best) })
  return t('intel.brief.watch.trendBestWorst', {
    span,
    best: best.r.ticker,
    bestVs: vs(best),
    worst: worst.r.ticker,
    worstVs: vs(worst),
  })
}

function counts(rows: WatchPulseRow[]): string | null {
  const priced = rows.filter((r) => r.day_pct != null)
  if (!priced.length) return null
  const up = priced.filter((r) => r.day_pct! >= 0.05).length
  const down = priced.filter((r) => r.day_pct! <= -0.05).length
  const flagged = rows.filter((r) => (r.findings ?? []).length > 0).length
  return flagged
    ? t('intel.brief.watch.countsFlagged', { up, down, flagged })
    : t('intel.brief.watch.counts', { up, down })
}

export function watchBrief(
  rows: WatchPulseRow[],
  period: TrendPeriod,
  benchSymbol?: string | null,
  /** The list the rows are (a list tab), for "the 6 names on Semis". */
  listName?: string | null,
  /** The user's brief verbosity; 5 (Lucius's narrative) renders as 4 here. */
  level: BriefLevel = 3,
): string | null {
  const first = today(rows, listName, level === 1)
  if (!first || level === 1) return first
  const detailed = level >= 4
  const event = coming(rows, level === 2 ? 0 : detailed ? rows.length : 2)
  const lead = event ? `${first} ${event}` : first
  if (level === 2) return lead
  const parts = [lead, trend(rows, period, benchSymbol), detailed ? counts(rows) : null]
  const cap = detailed ? DETAILED_MAX_LEN : MAX_LEN
  let out = lead
  for (const part of parts.slice(1)) {
    if (!part) continue
    if (event && `${out} ${part}`.length > cap) break
    out = `${out} ${part}`
  }
  return out
}
