import { fPct } from '../../utils/format'
import { Sparkline } from '../ui/Sparkline'
import { Explain } from './Explain'
import { fLevel, moveNote, nextEventText, pct1, toneColor } from './pulseHelp'
import type { TrendPeriod, WatchPulseRow } from '../../types/watchPulse'
import { useT, type MessageKey, type TFunction } from '../../i18n'

// The cells of one pulse row, left to right after the ticker: the trend line against its
// comparison (a dotted stand-in when there's no history for the period), the next scheduled
// event, and today's move with how unusual it is for this stock.

// The 52-week context and your buy zone, in words — the trend cell's tooltip when there's no line.
function rangeText(row: WatchPulseRow, sym: string, t: TFunction): string | null {
  const lo = row.week52_low
  const hi = row.week52_high
  if (lo == null || hi == null) return null
  const fromHigh = row.from_high_pct ?? 0
  const where =
    fromHigh >= -0.1
      ? t('intel.pulse.trend.atHigh')
      : t('intel.pulse.trend.belowHigh', { pct: Math.abs(fromHigh).toFixed(1) })
  const top = row.intent?.buy_below
  const zone = top
    ? row.intent?.buy_above
      ? `${fLevel(row.intent.buy_above)}–${fLevel(top)}`
      : `≤ ${fLevel(top)}`
    : null
  return (
    t('intel.pulse.trend.range', { lo: `${sym}${fLevel(lo)}`, hi: `${sym}${fLevel(hi)}` }) +
    ` · ${where}` +
    (zone ? ' · ' + t('intel.pulse.trend.yourZone', { zone }) : '')
  )
}

const PERIOD_WORDS: Record<TrendPeriod, MessageKey> = {
  '1M': 'intel.pulse.trend.period.1M',
  '3M': 'intel.pulse.trend.period.3M',
  '1Y': 'intel.pulse.trend.period.1Y',
}
const UNDER_SPAN: Record<TrendPeriod, MessageKey> = {
  '1M': 'intel.pulse.trend.under.1M',
  '3M': 'intel.pulse.trend.under.3M',
  '1Y': 'intel.pulse.trend.under.1Y',
}

// No line for this period: a flat dotted stand-in the same shape as a trend, never a second kind
// of chart in the column. The history is fetched in the background, so this is usually brief.
function TrendEmpty({
  row,
  period,
  sym,
}: {
  row: WatchPulseRow
  period: TrendPeriod
  sym: string
}) {
  const t = useT()
  const text = row.trend ? t(UNDER_SPAN[period]) : t('intel.pulse.trend.noHistory')
  const tip = [t('intel.pulse.trend.emptyTip', { text }), rangeText(row, sym, t)]
    .filter(Boolean)
    .join(' · ')
  return (
    <Explain
      className="intel-pulse-trend intel-pulse-trend--empty"
      role="img"
      label={tip}
      text={tip}
    >
      <span className="intel-pulse-trend-flat" aria-hidden="true" />
      <span className="intel-pulse-trend-cap">{text}</span>
    </Explain>
  )
}

// A short dashed stroke — the caption's key to the dashed line it names.
function DashKey() {
  return (
    <svg className="intel-pulse-trend-key" width="12" height="6" viewBox="0 0 12 6" aria-hidden>
      <line x1="0" y1="3" x2="12" y2="3" />
    </svg>
  )
}

export function TrendCell({
  row,
  period,
  sym,
  benchSymbol,
}: {
  row: WatchPulseRow
  period: TrendPeriod
  sym: string
  benchSymbol?: string | null
}) {
  const t = useT()
  const s = row.trend?.[period]
  if (!s || s.closes.length < 2) return <TrendEmpty row={row} period={period} sym={sym} />
  const intent = row.intent
  const band = intent?.buy_below ? { lo: intent.buy_above ?? 0, hi: intent.buy_below } : null
  const cmp = row.compare?.symbol || benchSymbol || t('intel.pulse.trend.market')
  const cmpWords =
    row.compare?.kind === 'sector'
      ? t('intel.pulse.trend.sectorFund', { cmp })
      : t('intel.pulse.trend.yourBenchmark', { cmp })
  const first = s.closes[0]!
  const last = s.closes[s.closes.length - 1]!
  // The comparison rebased to the stock's first close, so both lines start together and the gap
  // at the end is the move against it (its own price units would flatten the stock's line).
  const b0 = s.bench?.[0]
  const compare = s.bench && b0 ? s.bench.map((b) => (b / b0) * first) : null
  const tip = [
    `${t(PERIOD_WORDS[period])}: ${sym}${fLevel(first)} → ${sym}${fLevel(last)} (${pct1(s.pct)})`,
    s.vs_bench_pct != null && compare
      ? t('intel.pulse.trend.dashed', { what: cmpWords, pct: pct1(s.vs_bench_pct) })
      : null,
    s.vs_market_pct != null && benchSymbol
      ? t('intel.pulse.trend.vsBenchmark', { pct: pct1(s.vs_market_pct), bench: benchSymbol })
      : null,
    compare ? t('intel.pulse.trend.shading', { cmp }) : null,
    band ? t('intel.pulse.trend.band') : null,
    period === '1Y' && row.week52_low != null && row.week52_high != null
      ? t('intel.pulse.trend.range52', {
          lo: `${sym}${fLevel(row.week52_low)}`,
          hi: `${sym}${fLevel(row.week52_high)}`,
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Explain className="intel-pulse-trend" role="img" label={tip} text={tip}>
      <Sparkline
        className="intel-pulse-spark"
        values={s.closes}
        compare={compare}
        band={band}
        gapFill
        endDot
        up={s.pct >= 0}
        width={120}
        height={26}
        fluid
      />
      <span className="intel-pulse-trend-cap">
        <span style={{ color: toneColor(s.pct) }}>{pct1(s.pct)}</span>
        {s.vs_bench_pct != null && compare && (
          <span className="intel-pulse-trend-vs">
            {' · '}
            <DashKey />
            {t('intel.pulse.trend.vs', { pct: pct1(s.vs_bench_pct), cmp })}
          </span>
        )}
      </span>
    </Explain>
  )
}

export function NextCell({ row }: { row: WatchPulseRow }) {
  useT() // re-render on a language change: nextEventText translates at call time
  const ev = row.next_event ? nextEventText(row.next_event) : null
  if (!ev) return <span className="intel-pulse-next intel-pulse-next--none">—</span>
  return (
    <Explain
      className={`intel-pulse-next${ev.soon ? ' intel-pulse-next--soon' : ''}`}
      text={ev.title}
    >
      <span className="intel-pulse-next-main">{ev.main}</span>
      <span className="intel-pulse-next-sub">{ev.date}</span>
    </Explain>
  )
}

export function TodayCell({ row }: { row: WatchPulseRow }) {
  const t = useT()
  const note = moveNote(row.move)
  return (
    <span className="intel-pulse-today" role="group" aria-label={t('intel.pulse.changeToday')}>
      <span className="intel-pulse-day money" style={{ color: toneColor(row.day_pct) }}>
        {row.day_pct != null ? fPct(row.day_pct, { sign: true }) : '—'}
      </span>
      {note && (
        <Explain
          className={`intel-pulse-today-sub${note.loud ? ' intel-pulse-today-sub--loud' : ''}`}
          text={note.title}
        >
          {note.text}
        </Explain>
      )}
    </span>
  )
}
