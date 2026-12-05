// Next 30 days as a panel: the server picks the rows (today through +30 on the profile's clock),
// counts the days, and sums both totals — the list and its "going out" total come from one read.

import { fBase, fDate } from '../../../../utils/format'
import { Money } from '../../../ui'
import { WidgetShell } from '../WidgetShell'
import { rowCap } from '../widgetDisplayShared'
import { WidgetPlaceholder, WidgetSkeleton } from '../WidgetPlaceholder'
import { TimelineStrip } from '../Timeline'
import type { PanelDefinition, PanelViewProps } from './panel'
import type { UpcomingPanel } from './types'
import { useT, useTServer } from '../../../../i18n'
import { Trans } from '../../../../i18n/Trans'

// The calendar's colours: money coming in is green, money going out red.
const directionColor = (d: 'in' | 'out'): string => (d === 'in' ? 'var(--good)' : 'var(--bad)')

function UpcomingView({ instance, def, onNavigate, data, loading }: PanelViewProps<UpcomingPanel>) {
  const t = useT()
  const ts = useTServer()
  const footer = onNavigate && (
    <button type="button" className="ov-panel-link" onClick={() => onNavigate('commitments')}>
      {data?.no_dated_bills
        ? t('dashboard.widgets.overviewCashflowCore.addDueDates')
        : t('dashboard.widgets.overviewCashflowCore.allCommitments')}
      <svg
        width="11"
        height="11"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </button>
  )
  if (loading || !data) {
    return (
      <WidgetShell title={instance.title} base={def.title}>
        <WidgetSkeleton rows={3} />
      </WidgetShell>
    )
  }
  const overdueLine = data.overdue_count > 0 && (
    <button
      type="button"
      className="ov-upcoming-overdue"
      onClick={onNavigate ? () => onNavigate('commitments') : undefined}
      disabled={!onNavigate}
    >
      {t('dashboard.widgets.overviewCashflowCore.overdue', { count: data.overdue_count })}
      {data.overdue_total_base > 0 && (
        <>
          {' · '}
          <Money as="span">{fBase(data.overdue_total_base)}</Money>
        </>
      )}
    </button>
  )
  if (!data.rows.length) {
    return (
      <WidgetShell title={instance.title} base={def.title} footer={footer}>
        {overdueLine}
        <WidgetPlaceholder
          detail={
            data.no_dated_bills
              ? t('dashboard.widgets.overviewCashflowCore.noDatedBillsLong')
              : data.overdue_count
                ? t('dashboard.widgets.overviewCashflowCore.nothingElseDue')
                : t('dashboard.widgets.overviewCashflowCore.nothingDue')
          }
        />
      </WidgetShell>
    )
  }
  const cap = rowCap(instance, def)
  const visible = cap == null ? data.rows : data.rows.slice(0, cap)
  const hidden = cap == null ? [] : data.rows.slice(cap)
  const strip = (
    <TimelineStrip
      axis={[0, data.days]}
      ticks={[
        { pos: 0, label: t('dashboard.widgets.overviewCashflowCore.today') },
        { pos: data.days, label: t('dashboard.panels.upcoming.plusDays', { days: data.days }) },
      ]}
      events={data.rows.map((e) => ({
        pos: e.days,
        color: directionColor(e.direction),
        dateLabel: '',
        label: e.label,
      }))}
    />
  )
  return (
    <WidgetShell
      title={instance.title}
      base={def.title}
      meta={
        data.no_dated_bills ? t('dashboard.widgets.overviewCashflowCore.noDatedBills') : undefined
      }
      subhead={strip}
      footer={footer}
    >
      <div className="ov-upcoming-totals">
        {!data.no_dated_bills && (
          <p className="ov-upcoming-out">
            <Trans
              k="dashboard.widgets.overviewCashflowCore.goingOut"
              values={{ amount: <Money as="span">{fBase(data.going_out_total_base)}</Money> }}
            />
          </p>
        )}
        {data.coming_in_total_base > 0 && (
          <p className="ov-upcoming-income">
            <Trans
              k="dashboard.widgets.overviewCashflowCore.comingIn"
              values={{ amount: <Money as="span">{fBase(data.coming_in_total_base)}</Money> }}
            />
          </p>
        )}
        {overdueLine}
      </div>
      <div className="ov-upcoming">
        {visible.map((e, i) => (
          <div key={i} className="ov-upcoming-row">
            <span className="ov-upcoming-date">{fDate(e.date)}</span>
            <span className="ov-upcoming-dot" style={{ background: directionColor(e.direction) }} />
            <span className="ov-upcoming-label">
              {e.label} <span className="ov-upcoming-sub">• {ts(e.sub, e.i18n?.sub)}</span>
            </span>
            <span className="ov-upcoming-amt">
              {e.amount_base != null && <Money as="span">{fBase(e.amount_base)}</Money>}{' '}
              {e.days === 0
                ? t('dashboard.widgets.overviewCashflowCore.today')
                : t('dashboard.widgets.overviewCashflowCore.inDays', { days: e.days })}
            </span>
          </div>
        ))}
        {hidden.length > 0 && (
          <div className="ov-more">
            {t('dashboard.widgets.overviewCashflowCore.moreNext30', { count: hidden.length })}
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

export const upcomingPanel: PanelDefinition<UpcomingPanel> = {
  query: () => ({ source: 'panel_upcoming', params: {} }),
  signals: ['ledger', 'accounts', 'commitments', 'assets'],
  View: UpcomingView,
}
