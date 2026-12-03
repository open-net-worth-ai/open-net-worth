// Overview tab — condensed digests of Schedule / Funding / Actions with "goTo" deep-links into
// the other tabs. Ported from detail3.jsx's `OverviewTab`.
import type { Commitment } from '../../../types/commitments'
import { fBase, fCurrency } from '../../../utils/format'
import { daysUntil, fDual, fmtDate, fmtDay, isTracker } from '../../../utils/commitments'
import { computeCoverage } from './detailFunding'
import { FundingCoverageBar } from './FundingCoverageBar'
import { EntityRow } from '../../../lucius/EntityRow'
import type { EnvelopeAccrual } from '../../../utils/commitments'
import type { PositionMeta } from './fundingValue'
import type { DetailMutations } from './detailTypes'
import { CheckIcon, XIcon } from './icons'
import { ArrowRight } from '../../../ui/icons'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

const STATUS_LABEL: Record<string, string> = {
  paid: 'commitments.schedule.statusPaid',
  due: 'commitments.schedule.statusDue',
  overdue: 'commitments.common.overdue',
  upcoming: 'commitments.schedule.statusUpcoming',
}

function dispStatus(dueDate: string, status: string): string {
  if (status === 'paid') return 'paid'
  const d = daysUntil(dueDate)
  if (d < 0) return 'overdue'
  if (status === 'due' || d <= 14) return 'due'
  return 'upcoming'
}

interface OverviewProps {
  commitment: Commitment
  fx: Record<string, number>
  envelope: EnvelopeAccrual | null
  positions: Record<string, PositionMeta>
  goTo: (tab: 'schedule' | 'funding' | 'actions') => void
  m: DetailMutations
}

export function OverviewTab({ commitment: c, fx, envelope, positions, goTo, m }: OverviewProps) {
  const t = useT()
  const tracker = isTracker(c)
  const unpaid = [...c.installments]
    .filter((i) => i.status !== 'paid')
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 3)
  const { remaining, gap, scaleMax, segs } = computeCoverage(c, fx, envelope)
  const acts = [...(c.actions || [])]
    .filter((a) => a.status === 'pending')
    .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
    .slice(0, 3)

  return (
    <>
      <div className="c2-exp-sec">
        <div className="c2-exp-sec-h">
          <span className="c2-exp-sec-t">
            {tracker
              ? t('commitments.overview.nextContributions')
              : t('commitments.overview.nextPayments')}
          </span>
          <span className="c2-exp-sec-note">
            <button className="c2-link" onClick={() => goTo('schedule')}>
              {tracker
                ? t('commitments.overview.fullContributions')
                : t('commitments.overview.fullSchedule')}{' '}
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </span>
        </div>
        {unpaid.length === 0 && (
          <div className="c2-fund-empty">
            {tracker
              ? t('commitments.overview.allContributions')
              : t('commitments.overview.allPayments')}
          </div>
        )}
        {unpaid.map((i) => {
          const s = dispStatus(i.due_date, i.status)
          return (
            <EntityRow
              as="div"
              className="c3-ov-row"
              key={i.id}
              type="installment"
              id={i.id}
              label={i.label || `${c.name} instalment`}
              item={i}
              toFields={(it) => ({
                label: it.label,
                commitment_name: c.name,
                due_date: it.due_date,
                amount: it.amount,
                currency: c.currency,
                status: it.status,
              })}
              sublabel={`${c.name} • ${fmtDate(i.due_date)}`}
            >
              <span className="c3-ov-date">{fmtDate(i.due_date)}</span>
              <span className="c3-ov-label">
                {i.label}
                {i.description ? <span className="c3-ov-desc"> • {i.description}</span> : null}
              </span>
              <span className={'c2-si-badge ' + s}>{STATUS_LABEL[s] ? t(STATUS_LABEL[s]) : s}</span>
              <span className="c3-ov-amt money">{fDual(i.amount, c.currency, fx)}</span>
            </EntityRow>
          )
        })}
      </div>

      <div className="c2-exp-sec">
        <div className="c2-exp-sec-h">
          <span className="c2-exp-sec-t">{t('commitments.detail.tabFunding')}</span>
          <span className="c2-exp-sec-note">
            {!tracker &&
              (gap > 0 ? (
                <span className="c2-exp-sec-note bad" style={{ marginRight: 10 }}>
                  <Trans
                    k="commitments.funding.unfundedHead"
                    values={{
                      amount: fBase(gap),
                      money: (ch) => <span className="money">{ch}</span>,
                    }}
                  />
                </span>
              ) : (
                <span className="c2-exp-sec-note good" style={{ marginRight: 10 }}>
                  {t('commitments.funding.fullyFunded')}
                </span>
              ))}
            <button className="c2-link" onClick={() => goTo('funding')}>
              {t('commitments.overview.sources', { count: (c.funding_plan || []).length })}{' '}
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </span>
        </div>
        {(c.funding_plan || []).length === 0 ? (
          <div className="c2-fund-empty">
            {tracker
              ? t('commitments.overview.emptyContributions')
              : t('commitments.overview.emptyInstallments')}
          </div>
        ) : !tracker ? (
          <FundingCoverageBar
            segs={segs}
            gap={gap}
            scaleMax={scaleMax}
            remaining={remaining}
            fundingPlan={c.funding_plan || []}
            positions={positions}
          />
        ) : (
          <div className="c2-fund-empty">
            {(c.funding_plan || []).map((f) => f.label).join(' • ')}
          </div>
        )}
      </div>

      <div className="c2-exp-sec">
        <div className="c2-exp-sec-h">
          <span className="c2-exp-sec-t">{t('commitments.overview.comingUp')}</span>
          <span className="c2-exp-sec-note">
            <button className="c2-link" onClick={() => goTo('actions')}>
              {t('commitments.overview.allActions')} <ArrowRight size={13} aria-hidden="true" />
            </button>
          </span>
        </div>
        {acts.length === 0 && (
          <div className="c2-fund-empty">{t('commitments.overview.noPending')}</div>
        )}
        {acts.map((a) => {
          const od = !!a.due_date && daysUntil(a.due_date) < 0
          return (
            <EntityRow
              as="div"
              className="c3-ov-row"
              key={a.id}
              type="commitment_action"
              id={a.id}
              label={a.label}
              item={a}
              toFields={(it) => ({
                label: it.label,
                commitment_name: c.name,
                due_date: it.due_date,
                amount: it.amount,
                currency: it.currency || c.currency,
                status: it.status,
              })}
              sublabel={`${c.name} • ${fmtDate(a.due_date)}`}
            >
              <span className={'c3-ov-date' + (od ? ' od' : '')}>
                {od ? `${t('commitments.common.overdue')} • ` : ''}
                {a.due_date ? fmtDay(a.due_date) : '—'}
              </span>
              <span className="c3-ov-label">{a.label}</span>
              <span className="c2-act-cat">{a.category}</span>
              {a.amount != null && (
                <span className="c3-ov-amt money">
                  {fCurrency(a.amount, a.currency || c.currency)}
                </span>
              )}
              <span className="c3-ov-acts">
                <button
                  className="c2-need-icon-btn pay"
                  aria-label={t('commitments.common.markDone')}
                  title={t('commitments.common.markDone')}
                  onClick={() => void m.updateAction(a.id, { status: 'done' })}
                >
                  <CheckIcon />
                </button>
                <button
                  className="c2-need-icon-btn miss"
                  aria-label={t('commitments.common.notHappening')}
                  title={t('commitments.common.notHappening')}
                  onClick={() => void m.setActionMissed(a.id, a.funding_id, true)}
                >
                  <XIcon />
                </button>
              </span>
            </EntityRow>
          )
        })}
      </div>
    </>
  )
}
