import { useMemo, useState } from 'react'
import './activity.css'
import { fCurrency } from '../../../utils/format'
import { SummaryBar, Stack, ErrorState, TabSkeleton, Button } from '../../ui'
import { ChevronDown, Check } from '../../../ui/icons'
import { Spark } from '../../../lucius/identity'
import type { StatCard } from '../../ui'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { BottomSheet } from '../../ui/BottomSheet'
import { FilterGroupList, FilterSheet } from './FilterSheet'
import { ActivityCards, ActivityRows } from './ActivityRows'
import { useActivityView } from './useActivityView'
import type { ActivityRow } from './useActivityView'
import { useT, type TFunction } from '../../../i18n'

// ── Date-range options & bounds ───────────────────────────────────────────────

// Today's ISO date as a module-level constant, consistent within a session.
const TODAY = new Date().toISOString().slice(0, 10)

// Returns the last ~6 full quarters ending before the current partial quarter,
// starting from the quarter containing `todayISO`. The current (partial) quarter
// is included first so users can always filter to "this quarter so far".
export function buildRecentQuarters(
  todayISO: string,
): { k: string; label: string; short: string; start: string; end: string; q: number; y: number }[] {
  const [yr = 0, mo = 1] = todayISO.split('-').map(Number)
  // Quarter index 0-3 for months 1-12
  const curQ = Math.floor((mo - 1) / 3) // 0=Q1 1=Q2 2=Q3 3=Q4 (3 months per quarter)
  // Use integer (year*4 + curQ) to step backwards
  const curIdx = yr * 4 + curQ
  const QUARTER_MONTHS: [string, string, string][] = [
    ['01', '03', 'Jan–Mar'],
    ['04', '06', 'Apr–Jun'],
    ['07', '09', 'Jul–Sep'],
    ['10', '12', 'Oct–Dec'],
  ]
  // Last day of the quarter end-month (30 or 31; none end on 28/29)
  const QUARTER_END_DAY = ['31', '30', '30', '31']
  const quarters = []
  // Emit 6 quarters starting at current quarter
  for (let i = 0; i < 6; i++) {
    const idx = curIdx - i
    const q = idx % 4 // 0-3
    const y = Math.floor(idx / 4)
    const [mStart, mEnd, label] = QUARTER_MONTHS[q]!
    const k = `q${q + 1}-${y}`
    const start = `${y}-${mStart}-01`
    const end = `${y}-${mEnd}-${QUARTER_END_DAY[q]}`
    const qLabel = `Q${q + 1} ${y}`
    quarters.push({ k, label: `${qLabel} • ${label}`, short: qLabel, start, end, q: q + 1, y })
  }
  return quarters
}

interface RangeOption {
  k: string
  /** Fixed ranges: the catalog keys of the label and the short form. */
  labelKey?: string
  shortKey?: string
  /** Quarters: which quarter, rendered through the catalog. */
  q?: number
  y?: number
}

// Build the flat options list: fixed ranges + dynamic quarters
function buildRangeOptions(todayISO: string): (RangeOption & { start?: string; end?: string })[] {
  const fixed: RangeOption[] = [
    {
      k: 'today',
      labelKey: 'investments.activityTab.range.today',
      shortKey: 'investments.activityTab.range.todayShort',
    },
    {
      k: '7d',
      labelKey: 'investments.activityTab.range.7d',
      shortKey: 'investments.activityTab.range.7dShort',
    },
    {
      k: '30d',
      labelKey: 'investments.activityTab.range.30d',
      shortKey: 'investments.activityTab.range.30dShort',
    },
    {
      k: '60d',
      labelKey: 'investments.activityTab.range.60d',
      shortKey: 'investments.activityTab.range.60dShort',
    },
    {
      k: '90d',
      labelKey: 'investments.activityTab.range.90d',
      shortKey: 'investments.activityTab.range.90dShort',
    },
    {
      k: 'mtd',
      labelKey: 'investments.activityTab.range.mtd',
      shortKey: 'investments.activityTab.range.mtdShort',
    },
    {
      k: 'ytd',
      labelKey: 'investments.activityTab.range.ytd',
      shortKey: 'investments.activityTab.range.ytdShort',
    },
  ]
  const quarters = buildRecentQuarters(todayISO).map(({ k, start, end, q, y }) => ({
    k,
    start,
    end,
    q,
    y,
  }))
  return [...fixed, ...quarters]
}

const ACT_RANGES = buildRangeOptions(TODAY)

// Returns [startISO, endISO] (inclusive) for the given range key.
export function actRangeBounds(k: string, todayISO: string = TODAY): [string, string] {
  const ago = (n: number) => {
    const d = new Date(todayISO)
    d.setDate(d.getDate() - n)
    return d.toISOString().slice(0, 10)
  }
  switch (k) {
    case 'today':
      return [todayISO, todayISO]
    case '7d':
      return [ago(7), todayISO]
    case '30d':
      return [ago(30), todayISO]
    case '60d':
      return [ago(60), todayISO]
    case '90d':
      return [ago(90), todayISO]
    case 'mtd':
      return [todayISO.slice(0, 7) + '-01', todayISO]
    case 'ytd':
      return [todayISO.slice(0, 4) + '-01-01', todayISO]
    default: {
      // Quarter key: q1-2026, q2-2025, etc.
      const match = ACT_RANGES.find((r) => r.k === k)
      if (match && 'start' in match && match.start && match.end) {
        return [match.start, match.end]
      }
      // Fallback: 90d
      return [ago(90), todayISO]
    }
  }
}

const QUARTER_MONTH_KEYS = [
  'investments.activityTab.quarter.q1Months',
  'investments.activityTab.quarter.q2Months',
  'investments.activityTab.quarter.q3Months',
  'investments.activityTab.quarter.q4Months',
]

function quarterShort(t: TFunction, rg: RangeOption): string {
  return t('investments.activityTab.quarter.short', { q: rg.q ?? 0, year: rg.y ?? 0 })
}

function rangeLabel(t: TFunction, rg: RangeOption): string {
  if (rg.labelKey) return t(rg.labelKey)
  return t('investments.activityTab.quarter.label', {
    quarter: quarterShort(t, rg),
    months: t(QUARTER_MONTH_KEYS[(rg.q ?? 1) - 1] ?? ''),
  })
}

function shortLabel(t: TFunction, rangeKey: string): string {
  const rg = ACT_RANGES.find((r) => r.k === rangeKey)
  if (!rg) return rangeKey
  return rg.shortKey ? t(rg.shortKey) : quarterShort(t, rg)
}

// ── Type filter ───────────────────────────────────────────────────────────────

// Filter group → type set membership (null = show all)
const FILTER_TYPES: Record<string, string[] | null> = {
  all: null,
  buy: ['buy'],
  sell: ['sell'],
  income: ['dividend', 'coupon', 'interest'],
  // Money or shares moving between venues — never a sale, never P&L.
  transfers: ['deposit', 'withdrawal', 'transfer'],
  vest: ['vest'],
  fee: ['fee'],
}

const FILTER_LABELS: [string, string][] = [
  ['all', 'investments.activityTab.filter.all'],
  ['buy', 'investments.activityTab.filter.buy'],
  ['sell', 'investments.activityTab.filter.sell'],
  ['income', 'investments.activityTab.filter.income'],
  ['transfers', 'investments.activityTab.filter.transfers'],
  ['vest', 'investments.activityTab.filter.vest'],
  ['fee', 'investments.activityTab.filter.fee'],
]

// ── Sub-components ────────────────────────────────────────────────────────────

// The Realized-G/L tax callout that used to render here was REMOVED (owner call
// 2026-07-12): tax surfacing on the Activity tab is deferred until tax features
// are designed properly. The underlying data still exists (GET /api/realized-pnl)
// — only the banner is gone.

// ── Date-range dropdown ───────────────────────────────────────────────────────

interface RangeDropdownProps {
  range: string
  open: boolean
  presentation: 'menu' | 'sheet'
  onToggle: () => void
  onSelect: (k: string) => void
  onClose: () => void
}

// Wide: an anchored menu under the button. Phone: the app's standard bottom sheet, like the
// type filter beside it — a 13-row menu floating over the cards read as a stray card and
// clipped against the viewport edge (owner, 2026-09-04: "move date filters to bottom sheet").
function RangeDropdown({
  range,
  open,
  presentation,
  onToggle,
  onSelect,
  onClose,
}: RangeDropdownProps) {
  const t = useT()
  return (
    <div className="act-dd-wrap">
      <button
        className="act-dd-btn"
        type="button"
        onClick={onToggle}
        aria-label={t('investments.activityTab.dateRangeAria', { range: shortLabel(t, range) })}
        aria-haspopup={presentation === 'sheet' ? 'dialog' : 'menu'}
        aria-expanded={open}
      >
        {shortLabel(t, range)}
        <span className="cv">
          <ChevronDown size={12} strokeWidth={2} aria-hidden="true" />
        </span>
      </button>
      {open && presentation === 'menu' && (
        <>
          <div className="act-dd-scrim" onClick={onClose} />
          <div className="act-dd-menu">
            {ACT_RANGES.map((rg) => (
              <button
                key={rg.k}
                className="act-dd-item"
                type="button"
                onClick={() => {
                  onSelect(rg.k)
                  onClose()
                }}
              >
                {rangeLabel(t, rg)}
                {range === rg.k && <Check className="ck" size={14} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </>
      )}
      {open && presentation === 'sheet' && (
        <BottomSheet title={t('investments.activityTab.dateRange')} onClose={onClose}>
          <FilterGroupList
            groups={[
              {
                title: t('investments.activityTab.range'),
                options: ACT_RANGES.map((rg) => ({ id: rg.k, label: rangeLabel(t, rg) })),
                value: range,
                onChange: onSelect,
              },
            ]}
            onPick={onClose}
          />
        </BottomSheet>
      )}
    </div>
  )
}

// ── Activity table ────────────────────────────────────────────────────────────

interface ActivityTableProps {
  rows: ActivityRow[]
  total: number
  baseCurrency: string
  range: string
  rangeOpen: boolean
  onRangeToggle: () => void
  onRangeSelect: (k: string) => void
  onRangeClose: () => void
  onAskLucius?: (text: string) => void
}

function ActivityTable({
  rows,
  total,
  baseCurrency,
  range,
  rangeOpen,
  onRangeToggle,
  onRangeSelect,
  onRangeClose,
  onAskLucius,
}: ActivityTableProps) {
  const t = useT()
  const isMobile = useIsMobile()
  const [filter, setFilter] = useState<string>('all')
  const [q, setQ] = useState('')

  // Three filters compose: type chip AND search text.
  // Date-range filtering is done server-side (rows already scoped by [dateFrom, dateTo]).
  const shown = useMemo(() => {
    const types = FILTER_TYPES[filter]
    return rows.filter((r) => {
      if (types && !types.includes(r.type)) return false
      if (q) {
        const haystack = (
          (r.symbol || '') +
          ' ' +
          (r.name || '') +
          ' ' +
          (r.detail || '') +
          ' ' +
          (r.account_name || '') +
          ' ' +
          r.type
        ).toLowerCase()
        if (!haystack.includes(q.toLowerCase())) return false
      }
      return true
    })
  }, [rows, filter, q])

  return (
    <section className="act-card">
      {/* Filter row. Wide: chips LEFT, [range dropdown + search] RIGHT. Phone: the chips
          collapse into the FilterSheet and the row becomes [search (fills) | range | filter] —
          the same merged-filter toolbar Holdings uses (owner, 2026-09-04). */}
      <div className="act-filter-row">
        <div className="act-filter">
          {FILTER_LABELS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              className={'act-chip' + (filter === k ? ' on' : '')}
              onClick={() => setFilter(k)}
            >
              {t(l)}
            </button>
          ))}
        </div>
        <div className="act-filter-right">
          <RangeDropdown
            range={range}
            open={rangeOpen}
            presentation={isMobile ? 'sheet' : 'menu'}
            onToggle={onRangeToggle}
            onSelect={onRangeSelect}
            onClose={onRangeClose}
          />
          <input
            className="act-search-c"
            type="search"
            placeholder={t('investments.activityTab.searchPlaceholder')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label={t('investments.activityTab.searchAria')}
          />
          <FilterSheet
            className="act-type-filter"
            presentation={isMobile ? 'sheet' : 'popover'}
            title={t('investments.activityTab.filterTitle')}
            active={filter !== 'all'}
            groups={[
              {
                title: t('investments.activityTab.type'),
                options: FILTER_LABELS.map(([id, key]) => ({ id, label: t(key) })),
                value: filter,
                onChange: setFilter,
              },
            ]}
          />
        </div>
      </div>
      {isMobile ? (
        <ActivityCards rows={shown} baseCurrency={baseCurrency} />
      ) : (
        <ActivityRows rows={shown} baseCurrency={baseCurrency} />
      )}
      <div
        style={{
          borderTop: '1px solid var(--line)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          padding: '16px 18px 18px',
        }}
      >
        <span
          className="ui-text--sm ui-text--faint"
          style={{ flex: 1, minWidth: 220, fontSize: 11, color: 'var(--faint)' }}
        >
          {t('investments.activityTab.showing', { shown: shown.length, total })}
        </span>
        {onAskLucius && (
          <Button
            size="sm"
            variant="primary"
            className="fi-lucius"
            iconLeft={<Spark size={15} ariaHidden />}
            onClick={() => onAskLucius(t('investments.activityTab.askPrompt'))}
          >
            {t('investments.activityTab.askLucius')}
          </Button>
        )}
      </div>
    </section>
  )
}

// ── Summary cards ─────────────────────────────────────────────────────────────

function buildSummaryCards(
  count30d: number,
  netInvested30d: number,
  income30d: number,
  fees30d: number,
  baseCurrency: string,
  t: TFunction,
): StatCard[] {
  const fAmt = (n: number) => fCurrency(Math.abs(n), baseCurrency)
  const sign = (n: number) => (n >= 0 ? '+' : '−')
  return [
    { label: t('investments.activityTab.card.activity'), value: String(count30d) },
    {
      // Positive = money moved INTO investments; negative = net divestment.
      // No red tone either way — divesting is a direction, not a loss.
      label: t('investments.activityTab.card.netInvested'),
      value: sign(netInvested30d) + fAmt(netInvested30d),
    },
    {
      label: t('investments.activityTab.card.income'),
      value: '+' + fAmt(income30d),
      tone: income30d > 0 ? 'pos' : undefined,
    },
    // Fees have no direction (always a cost) — plain number, no forced sign
    // (owner call 2026-07-12: signs are for values that can go either way).
    { label: t('investments.activityTab.card.fees'), value: fAmt(fees30d) },
  ]
}

// ── Main component ────────────────────────────────────────────────────────────

export interface ActivityTabProps {
  onAskLucius?: (text: string) => void
  onNavigate?: (tab: string) => void
}

export function ActivityTab({ onAskLucius }: ActivityTabProps) {
  const t = useT()
  // Range state lives here so it drives the API fetch
  const [range, setRange] = useState('90d')
  const [rangeOpen, setRangeOpen] = useState(false)

  const [dateFrom, dateTo] = actRangeBounds(range)
  const { data, loading, error, retry } = useActivityView(dateFrom, dateTo)

  if (loading)
    return (
      <TabSkeleton variant="activity" label={t('investments.activityTab.loading')} header={false} />
    )
  if (error) return <ErrorState message={t('investments.activityTab.loadError')} onRetry={retry} />
  if (!data) return null

  const { rows, total, summary } = data

  // NOTE: we intentionally do NOT early-return an empty state when rows are empty —
  // that would hide the filter row (range / chips / search) and trap the user with no
  // way to widen the range. The table body shows a "no activity in this range" message
  // instead, keeping all controls reachable.
  const cards = buildSummaryCards(
    summary.count30d,
    summary.netInvested30d,
    summary.income30d,
    summary.fees30d,
    summary.baseCurrency,
    t,
  )

  return (
    <Stack gap="--space-5">
      <SummaryBar cards={cards} />
      <ActivityTable
        rows={rows}
        total={total}
        baseCurrency={data.baseCurrency}
        range={range}
        rangeOpen={rangeOpen}
        onRangeToggle={() => setRangeOpen((o) => !o)}
        onRangeSelect={setRange}
        onRangeClose={() => setRangeOpen(false)}
        onAskLucius={onAskLucius}
      />
    </Stack>
  )
}
