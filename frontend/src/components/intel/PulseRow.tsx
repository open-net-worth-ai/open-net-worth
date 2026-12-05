import type { ReactNode } from 'react'
import { TREND_PERIODS } from '../../hooks/usePulsePeriod'
import { SegmentedControl } from '../ui'
import { fPrice, getCurrencySymbol } from '../../utils/format'
import { Bell } from '../../ui/icons'
import { AssetLink } from './AssetLink'
import { Explain } from './Explain'
import { fSignedBase } from './storyMeta'
import { NextCell, TodayCell, TrendCell } from './PulseCells'
import { FINDING_HELP, toneColor } from './pulseHelp'
import type { TrendPeriod, WatchPulseRow } from '../../types/watchPulse'
import { useT, useTServer } from '../../i18n'
import { Trans } from '../../i18n/Trans'

// One pulse row and the column head above it — the TickerDesk's rows on My holdings and on each
// watchlist tab, so the header labels sit exactly over their figures.

function ContextLine({ row }: { row: WatchPulseRow }) {
  const t = useT()
  const ts = useTServer()
  const pe = row.forward_pe ? t('intel.pulse.row.fwdPe', { pe: row.forward_pe.toFixed(0) }) : null
  const first = row.position ? (
    <Trans
      k="intel.pulse.row.weightToday"
      values={{
        weight: row.position.weight.toFixed(1),
        today: (c) => <span style={{ color: toneColor(row.position!.day_pl) }}>{c}</span>,
        pl: fSignedBase(row.position.day_pl),
      }}
    />
  ) : (
    row.fit && ts(row.fit.note, row.fit.i18n?.note)
  )
  if (!first && !pe && !row.thesis) return null
  return (
    <>
      {(first || pe) && (
        <div className="intel-pulse-fit">
          {first}
          {first && pe ? ' · ' : ''}
          {pe && (
            <Explain className="" text={t('intel.pulse.row.fwdPeHelp')}>
              {pe}
            </Explain>
          )}
        </div>
      )}
      {row.thesis && (
        <div className="intel-pulse-thesis" title={t('intel.pulse.row.yourThesis')}>
          “{row.thesis}”
        </div>
      )}
    </>
  )
}

interface RowProps {
  row: WatchPulseRow
  period: TrendPeriod
  benchSymbol?: string | null
  onEditAlerts?: (row: WatchPulseRow) => void
  /** Tag a name you own (a list tab mixes owned and watched names; on Holdings all are owned). */
  markOwned?: boolean
  /** Extra content under the row — the desk puts the name's own stories here. */
  children?: ReactNode
  className?: string
}

export function PulseColHead({
  period,
  onPeriod,
}: {
  period: TrendPeriod
  onPeriod: (p: TrendPeriod) => void
}) {
  const t = useT()
  return (
    <div className="intel-pulse-grid intel-pulse-colhead">
      <span aria-hidden="true">{t('intel.pulse.col.ticker')}</span>
      <span className="intel-pulse-colhead-trend">
        <span aria-hidden="true">{t('intel.pulse.col.trend')}</span>
        <span className="intel-pulse-period">
          <SegmentedControl
            ariaLabel={t('intel.pulse.col.trendPeriod')}
            value={period}
            onChange={onPeriod}
            options={TREND_PERIODS.map((p) => ({ value: p, label: p }))}
          />
        </span>
      </span>
      <span className="intel-pulse-colhead-next" aria-hidden="true">
        {t('intel.pulse.col.next')}
      </span>
      <span className="intel-pulse-colhead-num" aria-hidden="true">
        {t('intel.pulse.col.today')}
      </span>
      <span />
    </div>
  )
}

export function PulseRow({
  row,
  period,
  benchSymbol,
  onEditAlerts,
  markOwned,
  children,
  className,
}: RowProps) {
  const t = useT()
  const sym = getCurrencySymbol(row.currency || undefined)
  const ts = useTServer()
  const chips = row.findings.slice(0, 3)
  return (
    <div className={`intel-pulse-row${className ? ` ${className}` : ''}`}>
      <div className="intel-pulse-grid">
        <AssetLink
          instrumentId={row.instrument_id || undefined}
          ticker={row.ticker}
          label={row.name}
          className="intel-pulse-id"
        >
          <span className="intel-pulse-idtop">
            <span className="intel-pulse-sym">{row.ticker}</span>
            <span className="intel-pulse-price money">
              {sym}
              {fPrice(row.price)}
            </span>
            {markOwned && row.position && (
              <span className="intel-pulse-owned">{t('intel.pulse.row.owned')}</span>
            )}
          </span>
          <span className="intel-pulse-name">{row.name}</span>
        </AssetLink>
        <TrendCell row={row} period={period} sym={sym} benchSymbol={benchSymbol} />
        <NextCell row={row} />
        <TodayCell row={row} />
        {onEditAlerts ? (
          <button
            type="button"
            className="intel-pulse-bell"
            onClick={() => onEditAlerts(row)}
            title={t('intel.pulse.row.alertsFor', { sym: row.ticker })}
            aria-label={t('intel.pulse.row.alertsFor', { sym: row.ticker })}
          >
            <Bell size={13} />
          </button>
        ) : (
          <span />
        )}
      </div>
      {chips.length > 0 && (
        <div className="intel-pulse-chips">
          {chips.map((f) => (
            <Explain
              key={f.kind}
              className={`intel-pulse-chip intel-pulse-chip--${f.tone}`}
              text={FINDING_HELP[f.kind] ? t(FINDING_HELP[f.kind]!) : ts(f.text, f.i18n?.text)}
            >
              {ts(f.text, f.i18n?.text)}
            </Explain>
          ))}
        </div>
      )}
      <ContextLine row={row} />
      {children}
    </div>
  )
}
