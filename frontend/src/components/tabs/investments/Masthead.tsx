// Masthead — portfolio summary bar with sparkline.
// Verbatim port of prototype Masthead({ d, variant='desk' }) — the "desk" variant.
// Layout: Market value (+ % of net worth) | Period gain (Today by default; issue #244) |
// YTD vs benchmark | Unrealized P&L.
//
// Below the phone breakpoint the grid collapses to a single hero cell plus one quiet meta
// line (spec 2026-07-30-investments-mobile-density D1). This is a JS branch, not
// `display: none`, because the cells carry the `data-ctx-fact` attributes Lucius reads off
// the DOM — CSS-hiding them would leave Lucius reporting facts the user cannot see.

import { useState, type ReactNode } from 'react'
import { fBase, fDate, fPct } from '../../../utils/format'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { useYtdStat } from '../../../hooks/useYtdStat'
import type { DerivedBook } from './useInvestmentsBook'
import { Sparkline } from '../../ui/Sparkline'
import { Skeleton } from '../../ui/Skeleton'
import { InfoPopover } from '../../ui/InfoPopover'
import { useT, type TFunction } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'
import {
  isToday,
  rememberHeaderWindow,
  rememberedHeaderWindow,
  type HeaderWindow,
} from './headerPeriod'
import { PeriodPicker } from './PeriodPicker'
import { usePeriodReturn, type PeriodFigures } from './usePeriodReturn'

interface Props {
  d: DerivedBook
  /** 30D value series for sparkline (oldest → newest). Empty = no sparkline. */
  sparkValues?: number[]
  /** Total net worth for % of NW calculation. */
  /** Daily P&L sum across all rows. */
  totalDay: number
  /** Unrealized P&L sum. */
  totalPL: number
}

function tone(v: number): string {
  return v >= 0 ? 'var(--good)' : 'var(--bad)'
}

function signed(v: number, f: (n: number) => string): string {
  return (v >= 0 ? '+' : '−') + f(Math.abs(v))
}

/** The window in words, for the desktop tile's label: "Today", "Last month", "Since 15 Nov". */
function longLabel(t: TFunction, w: HeaderWindow): string {
  if ('since' in w) return t('investments.period.sinceDate', { date: fDate(w.since) })
  if (w.period === 'TODAY') return t('investments.masthead.todayLabel')
  return t(`investments.period.long.${w.period}`)
}

/** The window as a chip on the phone: "Today", "1M", "Since 15 Nov". */
function shortLabel(t: TFunction, w: HeaderWindow): string {
  if ('since' in w) return t('investments.period.sinceDate', { date: fDate(w.since) })
  return t(`investments.period.short.${w.period}`)
}

const pctText = (fraction: number) => signed(fraction * 100, (n) => n.toFixed(2) + '%')

/** What follows the return on the period line: where a young book's window really starts,
 *  else the points against the benchmark, else nothing. */
function periodNote(t: TFunction, f: PeriodFigures, pts: boolean): ReactNode {
  if (f.clampedFrom) return t('investments.period.clampedSince', { date: fDate(f.clampedFrom) })
  if (f.excessPts == null || !f.benchSym) return null
  const key = f.excessPerYear
    ? 'investments.period.vsBenchYr'
    : pts
      ? 'investments.period.vsBenchPts'
      : 'investments.period.vsBench'
  return (
    <span style={{ color: tone(f.excessPts) }}>
      {t(key, { pts: signed(f.excessPts, (n) => n.toFixed(1)), bench: f.benchSym })}
    </span>
  )
}

export function Masthead({ d, sparkValues, totalDay, totalPL }: Props) {
  const t = useT()
  const up = totalDay >= 0
  const hasSpark = sparkValues && sparkValues.length >= 2
  // Both percentages are the server's (backend/services/investments_book.py): the book's share
  // of everything owned, and unrealized P&L as a return on what was PAID.
  const pctNW = d.pctOfPortfolio
  const portfolioTotal = d.portfolioTotal
  const uplPct = d.totalPLPct
  const isMobile = useIsMobile()
  // YTD belongs to the hero at every width; Portfolio brief contains insights only.
  const { stat: ytd } = useYtdStat()

  // The period tile's window, remembered on this device. Today is the book's own figure;
  // any other window is GET /api/returns over it.
  const [win, setWin] = useState<HeaderWindow>(rememberedHeaderWindow)
  const choose = (w: HeaderWindow) => {
    setWin(w)
    rememberHeaderWindow(w)
  }
  const today = isToday(win)
  const period = usePeriodReturn(win)
  const fig = period.figures
  const fact = today ? 'Today' : `Gain, ${longLabel(t, win)}`
  const uplInfo = <InfoPopover text={t('investments.masthead.unrealizedInfo')} />

  // On mobile this line IS the only period reading. Desktop gets a dedicated cell below.
  const mobileAmount = today ? (
    <span className="mask" style={{ color: tone(totalDay), fontWeight: 600 }} data-ctx-fact={fact}>
      {signed(totalDay, fBase)} {fPct(d.todayPct)}
    </span>
  ) : fig ? (
    <span className="mask" style={{ color: tone(fig.gain), fontWeight: 600 }} data-ctx-fact={fact}>
      {signed(fig.gain, fBase)} {fig.twr != null && pctText(fig.twr)}
    </span>
  ) : period.loading ? (
    <Skeleton width={110} height={13} />
  ) : (
    <span data-ctx-fact={fact}>—</span>
  )
  const todayLine = (
    <>
      <div className="mk-sum-sub mk-period-line">
        {mobileAmount}
        <PeriodPicker
          value={win}
          onChange={choose}
          triggerText={shortLabel(t, win)}
          presentation="sheet"
        />
      </div>
      {!today && fig && (fig.twr == null || periodNote(t, fig, true)) && (
        <div className="mk-sum-sub">
          {fig.twr == null ? t('investments.period.noReturn') : periodNote(t, fig, true)}
        </div>
      )}
      {!today && period.error && <div className="mk-sum-sub">{t('investments.period.error')}</div>}
    </>
  )

  // Desktop period cell: the value and the line under it.
  const periodValue = today ? (
    <>
      <div className="mk-sum-val mask" style={{ color: tone(totalDay) }} data-ctx-fact={fact}>
        {signed(totalDay, fBase)}
      </div>
      <div className="mk-sum-sub money" style={{ color: tone(totalDay) }}>
        {fPct(d.todayPct)}
      </div>
    </>
  ) : fig ? (
    <>
      <div className="mk-sum-val mask" style={{ color: tone(fig.gain) }} data-ctx-fact={fact}>
        {signed(fig.gain, fBase)}
      </div>
      <div className="mk-sum-sub money">
        {fig.twr == null ? (
          t('investments.period.noReturn')
        ) : (
          <>
            <span style={{ color: tone(fig.twr) }}>{pctText(fig.twr)}</span>
            {periodNote(t, fig, false) && (
              <>
                <span className="mk-period-dot"> · </span>
                {periodNote(t, fig, false)}
              </>
            )}
          </>
        )}
      </div>
    </>
  ) : period.loading ? (
    <>
      <div className="mk-sum-val">
        <Skeleton width={92} height={15} />
      </div>
      <div className="mk-sum-sub">
        <Skeleton width={60} height={10} />
      </div>
    </>
  ) : (
    <>
      <div className="mk-sum-val" data-ctx-fact={fact}>
        —
      </div>
      <div className="mk-sum-sub">{t('investments.period.error')}</div>
    </>
  )

  if (isMobile) {
    return (
      <div className="mk-sum mk-sum--solo">
        <div className="mk-sum-cell">
          {/* Hero on the left, YTD in the space to its right — which was otherwise dead
              whitespace. Owner rejected giving YTD a line of its own (2026-07-30). */}
          <div className="mk-sum-solo-top">
            <div className="mk-sum-solo-main">
              <div className="mk-sum-label">{t('investments.masthead.marketValue')}</div>
              <div className="mk-sum-val mk-sum-hero mask" data-ctx-fact="Market value">
                {fBase(d.grand)}
              </div>
              {todayLine}
            </div>
            {ytd && (
              <div className="mk-sum-ytd" data-ctx-fact="YTD return">
                <div className="mk-sum-label">
                  {ytd.benchYtd != null
                    ? t('investments.masthead.ytdVs', { bench: ytd.benchSym ?? '' })
                    : t('investments.masthead.ytd')}
                </div>
                <div className="mk-sum-ytd-pair">
                  <span className="mk-sum-ytd-val money" style={{ color: tone(ytd.portYtd) }}>
                    {(ytd.portYtd >= 0 ? '+' : '') + (ytd.portYtd * 100).toFixed(1) + '%'}
                  </span>
                  {ytd.benchYtd != null && (
                    <span className="mk-sum-ytd-bench">
                      {(ytd.benchYtd >= 0 ? '+' : '') + (ytd.benchYtd * 100).toFixed(1) + '%'}
                    </span>
                  )}
                </div>
                {ytd.ahead != null && (
                  <div
                    className="mk-sum-ytd-sub money"
                    style={{ color: ytd.ahead >= 0 ? 'var(--good)' : 'var(--bad)' }}
                  >
                    {ytd.ahead >= 0
                      ? t('investments.masthead.ahead', {
                          pts: (ytd.ahead >= 0 ? '+' : '−') + Math.abs(ytd.ahead).toFixed(1),
                        })
                      : t('investments.masthead.behind', {
                          pts: (ytd.ahead >= 0 ? '+' : '−') + Math.abs(ytd.ahead).toFixed(1),
                        })}
                  </div>
                )}
              </div>
            )}
          </div>
          {(totalPL !== 0 || pctNW > 0) && (
            <div className="mk-sum-meta">
              {totalPL !== 0 && (
                <span className="mk-sum-meta-item">
                  <span className="mk-sum-meta-k">{t('investments.masthead.unrealized')}</span>
                  <span
                    className="mask"
                    style={{ color: tone(totalPL), fontWeight: 600 }}
                    data-ctx-fact="Unrealized P&L"
                  >
                    {signed(totalPL, fBase)}
                  </span>
                  <span className="money" style={{ color: tone(totalPL) }}>
                    {t('investments.masthead.onCost', {
                      pct: signed(uplPct, (n) => n.toFixed(1) + '%'),
                    })}
                  </span>
                  {uplInfo}
                </span>
              )}
              {portfolioTotal > 0 && (
                <span className="mk-sum-meta-item" data-ctx-fact="% of net worth">
                  <Trans
                    k="investments.masthead.ofNetWorth"
                    values={{ pct: <span className="money">{pctNW.toFixed(1)}%</span> }}
                  />
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mk-sum mk-sum--4">
      {/* Hero cell — Market value + sparkline */}
      <div className="mk-sum-cell">
        <div className="mk-sum-label">{t('investments.masthead.marketValue')}</div>
        <div className="mk-sum-c1">
          <div>
            <div className="mk-sum-val mk-sum-hero mask" data-ctx-fact="Market value">
              {fBase(d.grand)}
            </div>
            {portfolioTotal > 0 && (
              <div className="mk-sum-sub" data-ctx-fact="% of net worth">
                <Trans
                  k="investments.masthead.ofNetWorth"
                  values={{ pct: <span className="money">{pctNW.toFixed(1)}%</span> }}
                />
              </div>
            )}
          </div>
          {hasSpark && (
            <div className="mk-spark-wrap">
              <Sparkline values={sparkValues!} up={up} width={150} height={38} />
              <span className="mk-spark-cap">{t('investments.masthead.spark30d')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Period gain — Today unless another window is picked; Portfolio brief is insights-only. */}
      <div className="mk-sum-cell">
        <div className="mk-sum-label">
          <PeriodPicker
            value={win}
            onChange={choose}
            triggerText={longLabel(t, win)}
            presentation="popover"
          />
        </div>
        {periodValue}
      </div>

      {/* YTD vs benchmark */}
      <div className="mk-sum-cell">
        <div className="mk-sum-label">
          {ytd?.benchYtd != null
            ? t('investments.masthead.ytdVs', { bench: ytd.benchSym ?? '' })
            : t('investments.masthead.ytdReturn')}
        </div>
        {ytd ? (
          <>
            <div className="mk-sum-val mk-sum-val-pair" data-ctx-fact="YTD return">
              <span className="money" style={{ color: tone(ytd.portYtd) }}>
                {(ytd.portYtd >= 0 ? '+' : '') + (ytd.portYtd * 100).toFixed(1) + '%'}
              </span>
              {ytd.benchYtd != null && (
                <span className="mk-sum-bench">
                  {(ytd.benchYtd >= 0 ? '+' : '') + (ytd.benchYtd * 100).toFixed(1) + '%'}
                </span>
              )}
            </div>
            {ytd.ahead != null && (
              <div className="mk-sum-sub money" style={{ color: tone(ytd.ahead) }}>
                {ytd.ahead >= 0
                  ? t('investments.masthead.ahead', {
                      pts: (ytd.ahead >= 0 ? '+' : '−') + Math.abs(ytd.ahead).toFixed(1),
                    })
                  : t('investments.masthead.behind', {
                      pts: (ytd.ahead >= 0 ? '+' : '−') + Math.abs(ytd.ahead).toFixed(1),
                    })}
              </div>
            )}
          </>
        ) : (
          <div className="mk-sum-val" data-ctx-fact="YTD return">
            —
          </div>
        )}
      </div>

      {/* Unrealized P&L */}
      <div className="mk-sum-cell">
        <div className="mk-sum-label mk-sum-label--info">
          {t('investments.masthead.unrealizedPl')}
          {uplInfo}
        </div>
        <div
          className="mk-sum-val mask"
          style={{ color: tone(totalPL) }}
          data-ctx-fact="Unrealized P&L"
        >
          {totalPL !== 0 ? signed(totalPL, fBase) : '—'}
        </div>
        {totalPL !== 0 && (
          <div className="mk-sum-sub money" style={{ color: tone(totalPL) }}>
            {t('investments.masthead.onCost', { pct: signed(uplPct, (n) => n.toFixed(1) + '%') })}
          </div>
        )}
      </div>
    </div>
  )
}
