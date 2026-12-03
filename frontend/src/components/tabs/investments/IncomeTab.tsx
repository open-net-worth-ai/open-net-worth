import './income.css'
import { useDataVersion } from '../../../hooks/useDataVersion'
import {
  Badge,
  Button,
  Cluster,
  EmptyState,
  ErrorState,
  Money,
  SummaryBar,
  TabSkeleton,
} from '../../ui'
import { CalendarCheck, CalendarClock, DollarSign } from '../../../ui/icons'
import { fBase, fCurrency, fDate, fPct } from '../../../utils/format'
import {
  useIncomeView,
  type IncomeHistoryRow,
  type IncomePaymentRow,
  type IncomeSourceRow,
} from './useIncomeView'
import { EntityRow } from '../../../lucius/EntityRow'
import { LuciusCta } from '../../intro/LuciusCta'
import { useT, type TFunction } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

// Source legend items — verbatim from prototype's INC_SRC.
const INC_SRC = {
  declared: {
    labelKey: 'investments.incomeTab.src.declared',
    dot: 'var(--primary)',
    descKey: 'investments.incomeTab.src.declaredDesc',
  },
  fixedIncome: {
    labelKey: 'investments.incomeTab.src.fixedIncome',
    dot: 'var(--warn)',
    descKey: 'investments.incomeTab.src.fixedIncomeDesc',
  },
  trailing: {
    labelKey: 'investments.incomeTab.src.trailing',
    dot: 'var(--muted)',
    descKey: 'investments.incomeTab.src.trailingDesc',
  },
} as const

// Kind and delivery labels stay English in the view model (Lucius's fields, comparisons).
const KIND_KEYS: Record<IncomeHistoryRow['kindLabel'], string> = {
  Dividend: 'investments.incomeTab.kind.dividend',
  Interest: 'investments.incomeTab.kind.interest',
  Distribution: 'investments.incomeTab.kind.distribution',
}
const DELIVERY_KEYS: Record<IncomeHistoryRow['deliveryLabel'], string> = {
  Cash: 'investments.incomeTab.delivery.cash',
  Reinvested: 'investments.incomeTab.delivery.reinvested',
}
const kindText = (t: TFunction, row: IncomeHistoryRow) => t(KIND_KEYS[row.kindLabel])

interface Props {
  /** Bumped after a dividend is recorded so this tab refetches income data. */
  version?: number
  onAskLucius?: (text: string) => void
}

const INCOME_MESSAGE =
  'Help me record my dividends and interest. Ask which holdings pay me; I can send a ' +
  'screenshot or statement of my payments instead of typing.'

// ── Source list rows ──────────────────────────────────────────────────────────

function SourceRow({ row }: { row: IncomeSourceRow }) {
  const t = useT()
  const src = INC_SRC[row.source]
  const dot = INC_SRC[row.source]?.dot ?? 'var(--fg-3)'
  return (
    <div className="inc-src-row">
      <div className="inc-src-id">
        <span className="inc-src-sym">{row.sym}</span>
        <span className="inc-src-nm">{row.name}</span>
      </div>
      <div className="inc-src-bar">
        <span
          className="inc-dot"
          style={{ background: dot }}
          title={src ? t(src.labelKey) : undefined}
        />
        <span className="inc-src-track">
          <span className="inc-src-fill" style={{ width: `${row.barPct}%`, background: dot }} />
        </span>
      </div>
      <span className="inc-src-amt money">{fBase(row.annualBase)}</span>
    </div>
  )
}

// ── Payment table row ─────────────────────────────────────────────────────────

function PaymentRow({ row }: { row: IncomePaymentRow }) {
  const t = useT()
  return (
    <div className="inc-pay-row">
      <span>
        <span className="inc-pay-sym">{row.sym}</span>{' '}
        <span className="inc-pay-nm">{row.name}</span>
      </span>
      <span className="inc-pay-date">
        {row.exDate}
        {row.exDaysUntil >= 0 && row.exDaysUntil <= 10 && (
          <span className="inc-soon">
            {t('investments.incomeTab.inDaysShort', { days: row.exDaysUntil })}
          </span>
        )}
      </span>
      <span className="inc-pay-date">{row.payDate}</span>
      <span className="inc-pay-amt">
        <span
          className="inc-pay-status"
          title={
            row.status === 'scheduled'
              ? t('investments.incomeTab.statusConfirmed')
              : t('investments.incomeTab.statusEstimated')
          }
        >
          {row.status === 'scheduled' ? (
            <CalendarCheck size={14} strokeWidth={2} />
          ) : (
            <CalendarClock size={14} strokeWidth={2} />
          )}
        </span>
        <span className="money">{fBase(row.amountBase)}</span>
      </span>
    </div>
  )
}

// ── Persisted income history ─────────────────────────────────────────────────

function RecentIncomePanel({
  rows,
  total,
  expanded,
  onToggle,
}: {
  rows: IncomeHistoryRow[]
  total: number
  expanded: boolean
  onToggle: () => void
}) {
  const t = useT()
  return (
    <div className="mk-panel">
      <div className="mk-panel-head">
        <span className="mk-panel-title">{t('investments.incomeTab.recentIncome')}</span>
        <span className="mk-panel-spacer" />
        <span className="mk-panel-sub">
          <Trans
            k="investments.incomeTab.receivedCount"
            values={{ count: <span className="money">{total}</span> }}
          />
        </span>
      </div>
      <div className="mk-panel-body">
        {total === 0 ? (
          <EmptyState
            title={t('investments.incomeTab.noRecordedTitle')}
            body={t('investments.incomeTab.noRecordedBody')}
          />
        ) : (
          <>
            <div className="inv-event-table inv-event-table--income">
              <div className="inv-event-head" aria-hidden="true">
                <span>{t('investments.incomeTab.col.dateReceived')}</span>
                <span>{t('investments.incomeTab.col.holding')}</span>
                <span>{t('investments.incomeTab.col.kind')}</span>
                <span>{t('investments.incomeTab.col.net')}</span>
                <span>{t('investments.incomeTab.col.method')}</span>
              </div>
              {/* EntityRow renders the host <div> itself and stamps data-entity-id + draggable
                  + data-ctx-*, making an income event @-mentionable, right-clickable
                  ("Ask Lucius about this") and draggable into the dock. `income` is a
                  registered mention type (descriptors/equity_lots.py, order=19). */}
              {rows.map((row) => (
                <EntityRow
                  as="div"
                  className="inv-event-row"
                  key={row.eventId}
                  type="income"
                  id={row.eventId}
                  label={row.symbol}
                  item={row}
                  toFields={(it) => ({
                    symbol: it.symbol,
                    income_kind: it.kindLabel,
                    currency: it.amountCurrency,
                    paid_at: it.date,
                  })}
                  search={`${row.symbol} ${row.name ?? ''} ${row.kindLabel}`}
                  sublabel={`${kindText(t, row)} • ${fDate(row.date, 'short', 'always')}`}
                >
                  <time className="inv-event-date" dateTime={row.date}>
                    {fDate(row.date, 'short', 'always')}
                  </time>
                  <span className="inv-event-holding" title={row.name || row.symbol}>
                    <strong>{row.symbol}</strong>
                    {row.name && <span className="inv-event-name">{row.name}</span>}
                    <span className="inv-event-mobile-meta"> • {kindText(t, row)}</span>
                  </span>
                  <span className="inv-event-kind">{kindText(t, row)}</span>
                  <span
                    className="inv-event-amount"
                    title={
                      row.amountBase !== null
                        ? undefined
                        : t('investments.incomeTab.fxUnavailableTitle')
                    }
                  >
                    <Money>
                      {row.amountBase !== null
                        ? fBase(row.amountBase)
                        : fCurrency(row.amountNative, row.amountCurrency)}
                    </Money>
                    {row.amountBase === null && (
                      <span className="inv-event-detail">
                        {t('investments.incomeTab.nativeFxUnavailable')}
                      </span>
                    )}
                  </span>
                  <span className="inv-event-method">
                    {/* i18n-ignore — compares the view model's value, not shown text */}
                    <Badge tone={row.deliveryLabel === 'Reinvested' ? 'neutral' : 'muted'}>
                      {t(DELIVERY_KEYS[row.deliveryLabel])}
                    </Badge>
                  </span>
                </EntityRow>
              ))}
            </div>
            {total > 8 && (
              <Button variant="ghost" size="sm" className="inv-event-toggle" onClick={onToggle}>
                {expanded
                  ? t('investments.incomeTab.showTop8')
                  : t('investments.incomeTab.showAllEvents', { count: total })}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function IncomeTab({ version = 0, onAskLucius }: Props) {
  // Local dividend saves bump `version`; any Lucius write bumps `anyWriteV`.
  const anyWriteV = useDataVersion('*')
  const view = useIncomeView(version + anyWriteV)
  const t = useT()

  if (view.loading) {
    return (
      <div className="mk-subt">
        <TabSkeleton variant="income" label={t('investments.incomeTab.loading')} header={false} />
      </div>
    )
  }

  if (view.error) {
    return (
      <div className="mk-subt">
        <ErrorState message={t('investments.incomeTab.loadFailed')} onRetry={view.retry} />
      </div>
    )
  }

  if (!view.hasAny) {
    return (
      <div className="mk-subt">
        <EmptyState
          fill
          icon={<DollarSign size={28} strokeWidth={1.5} aria-hidden="true" />}
          title={t('investments.incomeTab.emptyTitle')}
          body={t('investments.incomeTab.emptyBody')}
          action={
            <Cluster gap="--space-3" justify="center">
              <LuciusCta
                label={t('investments.incomeTab.addWithLucius')}
                message={INCOME_MESSAGE}
                onAskLucius={onAskLucius}
              />
            </Cluster>
          }
        />
      </div>
    )
  }

  const shownSrc = view.showAllSrc ? view.showAllSrc_allRows : view.sourceRows
  const shownPays = view.showAllPay ? view.allPaymentRows : view.paymentRows
  const shownHistory = view.showAllHistory ? view.allHistoryRows : view.historyRows

  return (
    <div className="mk-subt">
      {view.cards.length > 0 && <SummaryBar cards={view.cards} />}

      <div className="inc-grid">
        {/* ── Left: "Where your income comes from" ── */}
        <div className="mk-panel">
          <div className="mk-panel-head">
            <span className="inc-titlerow">
              <span className="mk-panel-title">{t('investments.incomeTab.whereTitle')}</span>
              <span
                className="inc-info"
                tabIndex={0}
                role="button"
                aria-label={t('investments.incomeTab.whatIsIncome')}
              >
                i<span className="inc-info-pop">{t('investments.incomeTab.whatIsIncomeBody')}</span>
              </span>
            </span>
            <span className="mk-panel-spacer" />
            <span className="mk-panel-sub">
              {t('investments.incomeTab.holdingsForecast', { count: view.totalSourceCount })}
            </span>
          </div>
          <div className="mk-panel-body">
            <div className="inc-src">
              {shownSrc.map((row) => (
                <SourceRow key={row.positionId} row={row} />
              ))}
              {view.restSrcCount > 0 && !view.showAllSrc && (
                <button
                  type="button"
                  className="inc-src-row inc-src-row--agg"
                  onClick={() => view.setShowAllSrc(true)}
                  title={t('investments.incomeTab.showAllHoldingsTitle')}
                >
                  <div className="inc-src-id">
                    <span className="inc-src-sym">
                      {t('investments.incomeTab.moreHoldings', { count: view.restSrcCount })}
                    </span>
                    <span className="inc-src-nm">
                      {t('investments.incomeTab.smallerContributors')}
                    </span>
                  </div>
                  <div className="inc-src-bar">
                    <span className="inc-dot" style={{ background: 'var(--fg-3)' }} />
                    <span className="inc-src-track">
                      <span
                        className="inc-src-fill"
                        style={{
                          width: `${view.restSrcBarPct}%`,
                          background: 'var(--fg-3)',
                          opacity: 0.55,
                        }}
                      />
                    </span>
                  </div>
                  <span className="inc-src-amt money">{fBase(view.restSrcSum)}</span>
                </button>
              )}
            </div>
            {view.restSrcCount > 0 && (
              <button className="inc-showall" onClick={() => view.setShowAllSrc((v) => !v)}>
                {view.showAllSrc
                  ? t('investments.incomeTab.showTop8')
                  : t('investments.incomeTab.showAllHoldings', { count: view.totalSourceCount })}
              </button>
            )}
            <p className="inc-cap">{t('investments.incomeTab.rankedCaption')}</p>
          </div>
        </div>

        {/* ── Right: "Is your income growing?" ── */}
        <div className="mk-panel">
          <div className="mk-panel-head">
            <span className="mk-panel-title">{t('investments.incomeTab.growingTitle')}</span>
          </div>
          <div className="mk-panel-body">
            {view.growth ? (
              <>
                <div className="inc-cmp">
                  <div className="inc-cmp-row">
                    <div className="inc-cmp-top">
                      <span className="inc-cmp-k">
                        {t('investments.incomeTab.receivedLast12m')}
                      </span>
                      <span className="inc-cmp-v money">{fBase(view.growth.received)}</span>
                    </div>
                    <div className="inc-bar">
                      <span
                        className="inc-bar-fill"
                        style={{
                          width: `${view.growth.receivedBarPct}%`,
                          background: 'var(--good)',
                        }}
                      />
                    </div>
                  </div>
                  <div className="inc-cmp-row">
                    <div className="inc-cmp-top">
                      <span className="inc-cmp-k">
                        {t('investments.incomeTab.forecastNext12m')}
                      </span>
                      <span className="inc-cmp-v">
                        <span className="money">{fBase(view.growth.projected)}</span>
                        {view.growth.growthPct != null && (
                          <span className="money">
                            <Badge tone={view.growth.growthPct >= 0 ? 'pos' : 'neg'}>
                              {fPct(view.growth.growthPct, { sign: true })}
                            </Badge>
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="inc-bar">
                      <span
                        className="inc-bar-fill"
                        style={{
                          width: `${view.growth.projectedBarPct}%`,
                          background: 'var(--good)',
                          opacity: 0.5,
                        }}
                      />
                    </div>
                  </div>
                </div>
                <p className="inc-chart-cap">{t('investments.incomeTab.growthCaption')}</p>
              </>
            ) : (
              <p className="inc-chart-cap">
                {view.incomeBaseTotalsAvailable === false
                  ? t('investments.incomeTab.growthFxUnavailable')
                  : t('investments.incomeTab.growthEmpty')}
              </p>
            )}
            <div className="inc-legend">
              <span className="inc-legend-h">{t('investments.incomeTab.howWeEstimate')}</span>
              {(Object.keys(INC_SRC) as Array<keyof typeof INC_SRC>).map((k) => (
                <div className="inc-legend-item" key={k}>
                  <span className="inc-dot" style={{ background: INC_SRC[k].dot }} />
                  <div>
                    <div className="inc-legend-k">{t(INC_SRC[k].labelKey)}</div>
                    <div className="inc-legend-d">{t(INC_SRC[k].descKey)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Upcoming payments ── */}
      {view.hasCalendar && (
        <div className="mk-panel">
          <div className="mk-panel-head">
            <span className="mk-panel-title">{t('investments.incomeTab.upcomingPayments')}</span>
            <span className="mk-panel-spacer" />
            <span className="mk-panel-sub">
              <Trans
                k="investments.incomeTab.calendarSub"
                values={{
                  days: view.calendarHorizonDays,
                  count: view.calendarCount,
                  total: <span className="money">{view.calendarTotalFmt}</span>,
                }}
              />
            </span>
          </div>
          <div className="mk-panel-body">
            {view.nextPayment && (
              <div className="inc-next">
                <div className="inc-next-l">
                  <span className="inc-next-tag">{t('investments.incomeTab.nextExDividend')}</span>
                  <span className="inc-next-main">
                    {view.nextPayment.sym} • {view.nextPayment.exRelDays}
                  </span>
                  <span className="inc-next-sub">
                    {t('investments.incomeTab.ownThrough', { date: view.nextPayment.exLabel })}
                  </span>
                </div>
                <div className="inc-next-r">
                  <span className="inc-next-amt money">{fBase(view.nextPayment.amountFmt)}</span>
                  <span className="inc-next-pay">
                    {t('investments.incomeTab.pays', { date: view.nextPayment.payLabel })}
                  </span>
                </div>
              </div>
            )}
            <div className="inc-pay">
              <div className="inc-pay-head">
                <span>{t('investments.incomeTab.col.holding')}</span>
                <span>{t('investments.incomeTab.col.exDividend')}</span>
                <span>{t('investments.incomeTab.col.payDate')}</span>
                <span style={{ textAlign: 'right' }}>{t('investments.incomeTab.col.amount')}</span>
              </div>
              {shownPays.map((p) => (
                <PaymentRow key={p.positionId} row={p} />
              ))}
            </div>
            {view.totalPaymentCount > 8 && (
              <button className="inc-showall" onClick={() => view.setShowAllPay((v) => !v)}>
                {view.showAllPay
                  ? t('investments.incomeTab.showFewer')
                  : t('investments.incomeTab.showAllPayments', { count: view.totalPaymentCount })}
              </button>
            )}
            <p className="inc-chart-cap">
              {t('investments.incomeTab.capOwn')}
              <br />
              {t('investments.incomeTab.capConfirmed')}
              <br />
              {t('investments.incomeTab.capEstimated')}
            </p>
          </div>
        </div>
      )}

      <RecentIncomePanel
        rows={shownHistory}
        total={view.totalHistoryCount}
        expanded={view.showAllHistory}
        onToggle={() => view.setShowAllHistory((value) => !value)}
      />
    </div>
  )
}
