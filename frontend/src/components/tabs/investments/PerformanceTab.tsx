import { useState } from 'react'
import { Button, Cluster, EmptyState, ErrorState, TabSkeleton } from '../../ui'
import { MaskedText } from '../../ui/MaskedText'
import { ChartLine } from '../../../ui/icons'
import { LuciusCta } from '../../intro/LuciusCta'
import { usePerformanceView } from './usePerformanceView'
import type { PerfStatCard } from './usePerformanceView'
import { PERFORMANCE_PERIODS } from './performancePeriod'
import { BenchmarkPicker } from './BenchmarkPicker'
import { PerfChart } from './PerfChart'
import './design.css'
import { useT } from '../../../i18n'

// ── StatInfo ──────────────────────────────────────────────────────────────────
// Inline hover-triggered info tooltip ("italic i" button + popover).
// Uses .mk-stat-info/.mk-stat-pop from design.css (CSS shows it on hover/focus).

/** .mk-stat-pop's width, and the gap it keeps from the screen's edges. */
const STAT_POP_W = 232
const STAT_POP_EDGE = 8

interface StatInfoProps {
  text: string
  alignRight?: boolean
}

function StatInfo({ text, alignRight }: StatInfoProps) {
  const t = useT()
  // Placed as it opens, inside the screen: a card's place in the desktop row says nothing once the
  // cards wrap (on a phone a right-hand card's tooltip ran off the screen, and on a narrow screen
  // neither side fits an icon mid-row). It opens where the CSS puts it, then shifts just enough.
  const [left, setLeft] = useState<number | null>(null)
  const place = (e: React.SyntheticEvent<HTMLElement>) => {
    const icon = e.currentTarget.getBoundingClientRect()
    const natural = alignRight ? icon.right + 5 - STAT_POP_W : icon.left - 5
    const max = window.innerWidth - STAT_POP_EDGE - STAT_POP_W
    const fitted = Math.max(STAT_POP_EDGE, Math.min(natural, max))
    setLeft(Math.round(fitted - icon.left))
  }
  return (
    <span
      className="mk-stat-info"
      tabIndex={0}
      role="button"
      aria-label={t('investments.performanceTab.whatDoesThisMean')}
      onPointerEnter={place}
      onFocus={place}
    >
      i
      <span
        className={'mk-stat-pop' + (alignRight ? ' r' : '')}
        style={left === null ? undefined : { left, right: 'auto' }}
      >
        {text}
      </span>
    </span>
  )
}

// ── StatBar ───────────────────────────────────────────────────────────────────
// Renders the prototype StatBar on top of .sumbar / .sumcard (.sk/.sv).
// The SummaryBar ui/ primitive doesn't carry .sk-row / StatInfo — we extend it here.

interface StatBarProps {
  cards: PerfStatCard[]
}

function StatBar({ cards }: StatBarProps) {
  // We can't pass the help text to the SummaryBar primitive (it doesn't know StatInfo),
  // so we render the cards ourselves using the same .sumbar/.sumcard/.sk/.sv structure.
  return (
    <div className="sumbar">
      {cards.map((c, i) => (
        <div className="sumcard" key={c.key}>
          <div className="sk">
            <span className="sk-row">
              {c.label}
              {c.help && <StatInfo text={c.help} alignRight={i >= cards.length - 2} />}
            </span>
          </div>
          <div className={`sv${c.tone ? ' ' + c.tone : ''}`}>{c.value}</div>
        </div>
      ))}
    </div>
  )
}

// ── PerformanceTab ────────────────────────────────────────────────────────────
// The Performance sub-tab of Investments. Uses usePerformanceView for all data
// and renders the exact prototype layout: StatBar → Returns panel → Risk panel.

const PERIODS = PERFORMANCE_PERIODS

// With nothing held there is no return to show yet, and the useful thing to say is why the
// screen is worth filling: one return across every broker, measured against the market.
const ADD_ALL_MESSAGE =
  'Help me add my investments from every broker and account I use, so I can compare my ' +
  'whole portfolio with the market. Ask which brokers I use; I can send screenshots or ' +
  'statements instead of typing. Ask me one thing at a time.'

export function PerformanceTab({
  noHoldings = false,
  onAddHolding,
  onAskLucius,
}: {
  /** Nothing is held yet: pitch adding holdings instead of a price-history explanation. */
  noHoldings?: boolean
  onAddHolding?: () => void
  onAskLucius?: (text: string) => void
} = {}) {
  const vm = usePerformanceView()
  const t = useT()

  const {
    period,
    setPeriod,
    benchKey,
    setBenchKey,
    loading,
    error,
    benchmarks,
    data,
    sufficient,
    returnCards,
    benchCards,
    series,
    hasBenchmark,
    benchLabel,
    fallbackNote,
    risk,
  } = vm

  // Combine return + bench cards for the StatBar
  const allCards = [...returnCards, ...benchCards]

  // Plain-English risk summary: if no risk data yet, skip it.
  const rkNote = risk?.summary ?? ''

  const isEmpty = !loading && !error && data && !sufficient

  return (
    <div className="mk-subt">
      {/* Loading skeleton */}
      {!noHoldings && loading && !data && (
        <TabSkeleton
          variant="performance"
          label={t('investments.performanceTab.loading')}
          header={false}
        />
      )}

      {/* Error */}
      {!noHoldings && !loading && error && (
        <ErrorState message={t('investments.performanceTab.loadFailed')} />
      )}

      {/* Empty: nothing held yet */}
      {noHoldings && (
        <EmptyState
          fill
          icon={<ChartLine size={28} strokeWidth={1.5} aria-hidden="true" />}
          title={t('investments.performanceTab.noHoldingsTitle')}
          body={t('investments.performanceTab.noHoldingsBody')}
          action={
            <Cluster gap="--space-3" justify="center">
              {onAddHolding && (
                <Button variant="primary" size="sm" onClick={onAddHolding}>
                  {t('investments.performanceTab.addHolding')}
                </Button>
              )}
              <LuciusCta
                label={t('investments.performanceTab.addWithLucius')}
                message={ADD_ALL_MESSAGE}
                onAskLucius={onAskLucius}
              />
            </Cluster>
          }
        />
      )}

      {/* Empty: not enough history */}
      {!noHoldings && isEmpty && (
        <EmptyState
          title={t('investments.performanceTab.noReturnTitle')}
          body={
            data?.data_quality.market_since
              ? t('investments.performanceTab.notEnoughHistoryBefore', {
                  date: data.data_quality.market_since,
                })
              : t('investments.performanceTab.figuresAppear')
          }
        />
      )}

      {/* Main content */}
      {!noHoldings && data && !error && sufficient && (
        <>
          {/* Return stat cards */}
          {allCards.length > 0 && <StatBar cards={allCards} />}

          {/* Returns & performance panel */}
          <div className="mk-panel">
            <div className="mk-panel-head">
              <span className="mk-panel-title">{t('investments.performanceTab.returnsTitle')}</span>
              <span className="mk-panel-spacer" />
              {benchmarks.length > 0 && (
                <BenchmarkPicker value={benchKey} roster={benchmarks} onPick={setBenchKey} />
              )}
              <div
                className="mk-seg mk-seg--periods"
                role="group"
                aria-label={t('investments.performanceTab.range')}
              >
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={period === p ? 'on' : ''}
                    aria-pressed={period === p}
                    onClick={() => setPeriod(p)}
                  >
                    {p === 'ALL' ? t('investments.performanceTab.all') : p}
                  </button>
                ))}
              </div>
            </div>
            <div className="mk-panel-body">
              {series.length >= 2 ? (
                <PerfChart series={series} hasBenchmark={hasBenchmark} benchLabel={benchLabel} />
              ) : (
                <EmptyState
                  title={t('investments.performanceTab.noChartTitle')}
                  body={t('investments.performanceTab.noChartBody')}
                />
              )}
              <div className="mk-legend">
                <span>
                  <i style={{ background: 'var(--good)' }} />
                  {t('investments.performanceTab.yourPortfolio')}
                </span>
                {hasBenchmark && (
                  <span>
                    <i style={{ background: 'var(--muted)' }} />
                    {benchLabel}
                  </span>
                )}
              </div>
              {fallbackNote && <p className="inc-chart-cap">{fallbackNote}</p>}
            </div>
          </div>

          {/* Risk-adjusted return panel */}
          <div className="mk-panel">
            <div className="mk-panel-head">
              <span className="mk-panel-title">{t('investments.performanceTab.riskTitle')}</span>
              <span className="mk-panel-spacer" />
              <span className="mk-panel-sub">
                {t('investments.performanceTab.riskSub', { period })}
              </span>
            </div>
            <div className="mk-panel-body">
              {risk ? (
                <>
                  <div className="rk-grid">
                    <div className="rk-cell">
                      <div className="rk-k">
                        <span className="sk-row">
                          {t('investments.performanceTab.volatility')}
                          <StatInfo text={t('investments.performanceTab.volatilityHelp')} />
                        </span>
                      </div>
                      <div className="rk-v money">
                        {risk.vol != null ? risk.vol.toFixed(1) + '%' : '—'}
                      </div>
                    </div>
                    <div className="rk-cell">
                      <div className="rk-k">
                        <span className="sk-row">
                          {t('investments.performanceTab.betaVs', { symbol: risk.betaSymbol })}
                          <StatInfo
                            text={t('investments.performanceTab.betaHelp', {
                              symbol: risk.betaSymbol,
                            })}
                          />
                        </span>
                      </div>
                      <div className="rk-v money">
                        {risk.beta != null ? risk.beta.toFixed(2) : '—'}
                      </div>
                    </div>
                    <div className="rk-cell">
                      <div className="rk-k">
                        <span className="sk-row">
                          {t('investments.performanceTab.sharpe')}
                          <StatInfo text={t('investments.performanceTab.sharpeHelp')} />
                        </span>
                      </div>
                      <div
                        className="rk-v money"
                        style={{
                          color:
                            risk.sharpe == null
                              ? 'var(--ink)'
                              : risk.sharpe >= 1
                                ? 'var(--good)'
                                : risk.sharpe < 0
                                  ? 'var(--bad)'
                                  : 'var(--ink)',
                        }}
                      >
                        {risk.sharpe != null ? risk.sharpe.toFixed(2) : '—'}
                      </div>
                    </div>
                    <div className="rk-cell">
                      <div className="rk-k">
                        <span className="sk-row">
                          {t('investments.performanceTab.maxDrawdown')}
                          <StatInfo
                            text={t('investments.performanceTab.maxDrawdownHelp')}
                            alignRight
                          />
                        </span>
                      </div>
                      <div className="rk-v money" style={{ color: 'var(--bad)' }}>
                        {risk.mdd != null ? risk.mdd.toFixed(1) + '%' : '—'}
                      </div>
                    </div>
                  </div>
                  {rkNote && (
                    <p className="inc-chart-cap">
                      <MaskedText>{rkNote}</MaskedText>
                    </p>
                  )}
                </>
              ) : (
                <EmptyState
                  title={t('investments.performanceTab.riskUnavailableTitle')}
                  body={t('investments.performanceTab.riskUnavailableBody')}
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
