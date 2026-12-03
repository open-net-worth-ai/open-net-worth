// budgetLens/proportional/PropHero.tsx — the 50/30/20 hero. Two states: before anything is spent it
// shows the PLAN (each group's share of your income, and what's left to save); after, the REAL
// month — a verdict over two columns: one small tile per counted group and Savings (a bar of what
// it actually took, a tick at its share, "61% / 30%") on the left, what's spending more than usual
// on the right. The groups are the
// book's Zero-Based groups (2026-09-26).
import type { CSSProperties, ReactNode } from 'react'
import { Button } from '../../../../ui'
import { Spark } from '../MethodCard'
import { SAVE_COLOR, byTheDay, fmt, monthName as monthOf, paceLabel } from './propMath'
import type { HeroTone, Insight, PropDerived } from './propMath'
import type { PropMonth } from './propApi'
import { useT, type TFunction } from '../../../../../i18n'
import { Trans } from '../../../../../i18n/Trans'

/** The hero's status tint (plan.css) — green on track, yellow warned, red past income. */
const TONE_CLASS: Record<HeroTone, string> = {
  good: ' pt-hero--good',
  warn: ' pt-hero--warn',
  bad: ' pt-hero--bad',
}

interface Share {
  key: string
  name: string
  color: string
  /** What it took, as a percent of income (or of spending, with no income). */
  pct: number
  target: number | null
  bad: boolean
}

function shares(d: PropDerived, tr: TFunction): Share[] {
  const base = d.income > 0 ? d.income : d.outflow || 1
  // A group with no envelopes and no share says nothing a bar could show.
  const rows: Share[] = d.counted
    .filter((f) => f.rows.length || f.g.target !== null)
    .map((f) => ({
      key: f.g.id,
      name: f.g.name,
      color: f.color,
      pct: (f.spent / base) * 100,
      target: d.income > 0 ? f.share : null,
      bad: f.over,
    }))
  if (d.income > 0)
    rows.push({
      key: 'savings',
      name: tr('plan.lens.hero.savings'),
      color: SAVE_COLOR,
      pct: (Math.max(0, d.saved) / d.income) * 100,
      target: d.saveTarget,
      bad: d.saved < 0 || (d.saveTarget !== null && (d.saved / d.income) * 100 < d.saveTarget),
    })
  return rows
}

/** Which income the savings are measured against, so this figure is never read as the same claim as
 *  Reports' last-month rate or Cash Flow's savings rate. A running month always uses the usual
 *  monthly income from the profile (this month's pay may not have arrived); a closed one the income
 *  that did arrive. */
function savingsBasis(m: PropMonth, tr: TFunction): string {
  const month = monthOf(m.month)
  if (m.income.source === 'actual') return tr('plan.lens.hero.basisActual', { month })
  return tr('plan.lens.hero.basisUsual', { month })
}

function savingsBasisTitle(m: PropMonth, tr: TFunction): string {
  if (m.income.source === 'actual') return tr('plan.lens.hero.basisTitleActual')
  const arrived = m.income.actual
  const amount = fmt(m.income.amount)
  return arrived > 0
    ? tr('plan.lens.hero.basisTitleArrived', { amount, arrived: fmt(arrived) })
    : tr('plan.lens.hero.basisTitleNotYet', { amount })
}

/** Savings against the goal, in money: "You saved S$5,363 (31%) — S$730 short of your 35% goal";
 *  a running month says where its pace is heading. */
function SavingsLine({ t, m }: { t: Extract<Insight, { kind: 'save' }>; m: PropMonth }) {
  const tr = useT()
  const month = monthOf(m.month)
  const lead = t.early
    ? t.amount < 0
      ? tr('plan.lens.hero.earlyOver', { month, amount: fmt(-t.amount) })
      : tr('plan.lens.hero.earlySave', { month, amount: fmt(t.amount) })
    : t.amount < 0
      ? tr(t.running ? 'plan.lens.hero.paceOver' : 'plan.lens.hero.spentOver', {
          amount: fmt(-t.amount),
        })
      : tr(t.running ? 'plan.lens.hero.paceSave' : 'plan.lens.hero.saved', {
          amount: fmt(t.amount),
        })
  const goal =
    t.gap === null || t.target === null
      ? ''
      : Math.abs(t.pct - t.target) <= 1
        ? tr('plan.lens.hero.goalRightOn', { goal: t.target })
        : tr(t.gap < 0 ? 'plan.lens.hero.goalShort' : 'plan.lens.hero.goalPast', {
            amount: fmt(Math.abs(t.gap)),
            goal: t.target,
          })
  return (
    <span className="pt-ins-t" title={savingsBasisTitle(m, tr)}>
      <b>{lead}</b>
      {t.amount >= 0 && ` (${t.pct}%)`}
      {goal}
      <span className="pt-ins-basis">{savingsBasis(m, tr)}</span>
    </span>
  )
}

/** "Wants is S$2,300 above usual, led by Travel (+S$1,950)" — "was", once the month has closed;
 *  its title says what usual was. */
const bold = (c: ReactNode) => <b>{c}</b>

function InsightLine({ t, m, byDay }: { t: Insight; m: PropMonth; byDay: boolean }) {
  const tr = useT()
  const past = m.status === 'past'
  if (t.kind === 'save') return <SavingsLine t={t} m={m} />
  if (t.kind === 'caps')
    return (
      <span className="pt-ins-t">
        <Trans
          k={past ? 'plan.lens.hero.capsAddedUp' : 'plan.lens.hero.capsAddUp'}
          values={{ name: t.name, amount: fmt(t.amount), pct: t.target, b: bold }}
        />
      </span>
    )
  const when = byDay ? byTheDay(m.day) : ''
  return (
    <span
      className="pt-ins-t"
      title={tr('plan.lens.hero.usualTitle', {
        usual: fmt(t.usual),
        when,
        pace: paceLabel(m, byDay),
        last: fmt(t.last),
      })}
    >
      <Trans
        k={past ? 'plan.lens.hero.wasAboveUsual' : 'plan.lens.hero.isAboveUsual'}
        values={{ name: t.name, amount: fmt(t.amount), b: bold }}
      />
      {t.lead && tr('plan.lens.hero.ledBy', { name: t.lead.name, amount: fmt(t.lead.amount) })}
    </span>
  )
}

export function PropHero({
  m,
  d,
  onLucius,
  onConfigure,
  onCapsFromAverage,
}: {
  m: PropMonth
  d: PropDerived
  onLucius: (prompt: string) => void
  /** Opens Configure — where each group's share is set. */
  onConfigure: () => void
  /** Offered while nothing has a cap yet — every envelope's 3-month average, rounded up. */
  onCapsFromAverage?: () => void
}) {
  const t = useT()
  const { income } = d
  const monthName = monthOf(m.month)

  if (!d.hasSpend) {
    const planned = d.counted.filter((f) => f.g.target !== null)
    const noCaps = d.counted.every((f) => f.capSum === 0)
    // Suggesting caps is only an offer while an envelope still has none (owner, 2026-09-28).
    const uncapped = d.counted.some((f) => f.rows.some((e) => !(e.cap && e.cap > 0)))
    return (
      <div className="pt-hero pt-plan">
        <div className="pt-plan-top">
          <span className="pt-verdict">
            {d.isFuture
              ? t('plan.lens.hero.notStarted', { month: monthName })
              : t('plan.lens.hero.nothingSpent')}
          </span>
          {income > 0 && (
            <span className="pt-plan-inc">
              {t('plan.lens.hero.yourIncome', { amount: fmt(income) })}
            </span>
          )}
          <span className="bo-spacer" />
          {!d.hasTargets ? (
            <Button variant="secondary" size="dense" onClick={onConfigure}>
              {t('plan.lens.hero.giveShare')}
            </Button>
          ) : (
            onCapsFromAverage &&
            noCaps && (
              <Button variant="secondary" size="dense" onClick={onCapsFromAverage}>
                {t('plan.lens.hero.capsFromAverage')}
              </Button>
            )
          )}
          {(!d.hasTargets || uncapped) && (
            <Button
              variant="primary"
              size="dense"
              className="fi-lucius"
              iconLeft={<Spark size={15} />}
              onClick={() =>
                onLucius(
                  d.hasTargets
                    ? 'Suggest caps for my envelopes that fit each group’s share of my income'
                    : 'Suggest a share of my income for each budget group, from my spending',
                )
              }
            >
              {d.hasTargets ? t('plan.lens.hero.luciusCaps') : t('plan.lens.hero.luciusShares')}
            </Button>
          )}
        </div>
        {planned.length > 0 && income > 0 && (
          <>
            <div
              className="pt-plan-bar"
              style={
                {
                  gridTemplateColumns: [...planned.map((f) => f.g.target), d.saveTarget ?? 0]
                    .map((n) => `${n}fr`)
                    .join(' '),
                } as CSSProperties
              }
            >
              {planned.map((f) => (
                <span key={f.g.id} style={{ background: f.color }} />
              ))}
              <span style={{ background: SAVE_COLOR }} />
            </div>
            <div className="pt-plan-cols pt-plan-cols--wrap">
              {[
                ...planned.map((f) => ({ k: f.g.id, n: f.g.name, c: f.color, t: f.g.target! })),
                {
                  k: 'savings',
                  n: t('plan.lens.hero.savings'),
                  c: SAVE_COLOR,
                  t: d.saveTarget ?? 0,
                },
              ].map((p) => (
                <div key={p.k} className="pt-plan-col">
                  <span className="k">
                    <i style={{ background: p.c }} />
                    <span>
                      {p.n} <b>{p.t}%</b>
                    </span>
                  </span>
                  <span className="v">
                    <b>{fmt(Math.round((income * p.t) / 100))}</b>{' '}
                    {p.k === 'savings' ? t('plan.lens.hero.toSave') : t('plan.lens.hero.toSpend')}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    )
  }

  const closed = d.isPast && m.income.source === 'actual'
  // Balanced rows: five tiles beside the insights sit 3 + 2, never 4 + 1.
  const tiles = shares(d, t)
  const cols = Math.ceil(tiles.length / Math.ceil(tiles.length / (d.insights.length ? 3 : 5)))
  const vs = paceLabel(m, d.pace.byDay)
  return (
    <div className={'pt-hero pt-plan' + (d.tone ? TONE_CLASS[d.tone] : '')}>
      <div className="pt-plan-top">
        <span className={'pt-verdict' + (d.tone === 'bad' ? ' bad' : d.verdict.bad ? ' warn' : '')}>
          {d.verdict.text}
        </span>
        <span className="bo-spacer" />
        {income > 0 && (
          <span
            className="pt-plan-inc"
            title={closed ? t('plan.lens.hero.againstArrived') : t('plan.lens.hero.againstUsual')}
          >
            {t('plan.lens.hero.spentOf', { spent: fmt(d.outflow), income: fmt(income) })}
          </span>
        )}
        {d.hasCmp && Math.abs(d.paceDiff) >= 1 && (
          <span
            className={'pt-plan-pace ' + (d.paceDiff > 0 ? 'up' : 'down')}
            title={t('plan.lens.hero.paceTitle', { vs })}
          >
            <b>{(d.paceDiff > 0 ? '+' : '−') + fmt(Math.abs(d.paceDiff))}</b>{' '}
            {t('plan.lens.hero.spendingVs', { month: vs.split(' ')[0]!.slice(0, 3) })}
            {d.pace.byDay ? byTheDay(m.day) : ''}
          </span>
        )}
      </div>
      <div className="pt-hero-body">
        <div className="pt-shares" style={{ '--cols': cols } as CSSProperties}>
          {tiles.map((s) => {
            // A group whose refunds outran its spend took nothing: an empty bar, never a negative
            // width (the browser drops that and keeps the previous month's bar).
            const shown = Math.max(0, Math.min(100, s.pct))
            const within =
              s.target === null || s.key === 'savings' ? shown : Math.min(shown, s.target)
            return (
              <div key={s.key} className="pt-share">
                <span className="pt-share-l">
                  <i style={{ background: s.color }} />
                  <span>{s.name}</span>
                </span>
                <span
                  className="pt-share-bar"
                  style={{ '--c': s.color } as CSSProperties}
                  role="img"
                  aria-label={
                    t(
                      income > 0
                        ? 'plan.lens.hero.shareOfIncome'
                        : 'plan.lens.hero.shareOfSpending',
                      {
                        name: s.name,
                        pct: Math.round(s.pct),
                      },
                    ) +
                    (s.target !== null ? t('plan.lens.hero.shareTarget', { pct: s.target }) : '')
                  }
                >
                  {shown > within && <i className="over" style={{ width: shown + '%' }} />}
                  <i
                    className={'in' + (shown > within ? ' cut' : '')}
                    style={{ width: within + '%' }}
                  />
                  {!!s.target && <b className="tick" style={{ left: s.target + '%' }} />}
                </span>
                <span className="pt-share-n">
                  <b className={s.bad ? 'bad' : ''}>{Math.round(s.pct)}%</b>
                  {s.target !== null && ` / ${s.target}%`}
                </span>
              </div>
            )
          })}
        </div>
        {d.insights.length > 0 && (
          <ul className="pt-ins">
            {d.insights.map((ins) => (
              <li key={ins.key}>
                <i style={{ background: ins.color }} />
                <InsightLine t={ins} m={m} byDay={d.pace.byDay} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
