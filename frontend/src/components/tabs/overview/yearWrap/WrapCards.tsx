// The story's cards. Each takes the wrap and draws one idea; which cards there are is
// `wrapCards`' decision (wrapStory.ts).
import type { ReactNode } from 'react'
import { useT } from '../../../../i18n'
import { fBaseWhole, fDate, fMonth } from '../../../../utils/format'
import { Button, Money } from '../../../ui'
import { MaskedText } from '../../../ui/MaskedText'
import type { YearWrap } from './types'
import { driverLine, factText, signedMoney, suggestionText, wrapPct } from './wrapCopy'
import { YearRing } from './YearRing'

function Card({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="yw-card">
      <h2 className="yw-title">{title}</h2>
      {children}
    </div>
  )
}

export function OpenCard({ w }: { w: YearWrap }) {
  const t = useT()
  return (
    <div className="yw-card yw-card--open">
      <YearRing year={w.year} months={w.months} className="yw-ring--hero" />
      <h2 className="yw-title yw-title--hero">{t('wrap.open.title', { year: w.year })}</h2>
      <p className="yw-lead">
        {w.partial ? t('wrap.open.since', { date: fDate(w.from, 'long') }) : t('wrap.open.body')}
      </p>
      {!w.final && <p className="yw-note">{t('wrap.open.soFar', { date: fDate(w.to, 'long') })}</p>}
    </div>
  )
}

export function NetWorthCard({ w }: { w: YearWrap }) {
  const t = useT()
  const nw = w.net_worth
  if (!nw) return null
  const change = fBaseWhole(Math.abs(nw.delta))
  return (
    <div className="yw-card">
      <p className="yw-lead">
        {w.partial ? t('wrap.netWorth.startSince') : t('wrap.netWorth.start')}
      </p>
      <Money as="div" className="yw-figure yw-figure--was">
        {fBaseWhole(nw.start)}
      </Money>
      <p className="yw-lead">{w.final ? t('wrap.netWorth.end') : t('wrap.netWorth.now')}</p>
      <Money as="div" className="yw-figure yw-figure--big">
        {fBaseWhole(nw.end)}
      </Money>
      <p className="yw-lead">
        {nw.direction === 'flat' ? (
          t('wrap.netWorth.flat')
        ) : (
          <>
            {t(`wrap.netWorth.${nw.direction}`)}{' '}
            <Money className={`yw-change yw-change--${nw.direction}`}>{change}</Money>
            {nw.pct != null && (
              <>
                {' · '}
                <Money className={`yw-change yw-change--${nw.direction}`}>
                  {wrapPct(nw.pct, true)}
                </Money>
              </>
            )}
          </>
        )}
      </p>
    </div>
  )
}

export function WhyCard({ w }: { w: YearWrap }) {
  const t = useT()
  const nw = w.net_worth
  if (!nw) return null
  return (
    <Card title={driverLine(nw, t)}>
      <ul className="yw-parts">
        {nw.parts.map((p) => (
          <li key={p.key} className="yw-part">
            <span className="yw-part-name">{t(`wrap.part.${p.key}`)}</span>
            <Money className="yw-part-amount">{signedMoney(p.amount)}</Money>
            <span className="yw-track" aria-hidden="true">
              <span
                className={`yw-bar ${p.amount < 0 ? 'yw-bar--down' : ''}`}
                style={{ width: `${p.bar}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
      <p className="yw-total">
        <span>{t('wrap.why.total')}</span>
        <Money>{signedMoney(nw.delta)}</Money>
      </p>
    </Card>
  )
}

export function MonthsCard({ w }: { w: YearWrap }) {
  const t = useT()
  const m = w.months
  if (!m) return null
  // Both halves share one scale, and the lower one is only as deep as the worst month.
  const up = Math.max(...m.bars.map((b) => (b.delta >= 0 ? b.bar : 0)))
  const down = Math.max(...m.bars.map((b) => (b.delta < 0 ? b.bar : 0)))
  const height = (bar: number, half: number) => ({ height: `${(bar / half) * 100}%` })
  const hardest = m.hardest.delta < 0 ? 'wrap.months.hardest' : 'wrap.months.quietest'
  return (
    <Card title={t('wrap.months.title', { month: fMonth(m.best.ym, 'long', 'never') })}>
      <div className="yw-months" aria-hidden="true">
        {m.bars.map((b) => (
          <span key={b.ym} className="yw-month">
            <span className="yw-month-half" style={{ flex: up }}>
              {b.delta >= 0 && <span className="yw-month-up" style={height(b.bar, up)} />}
            </span>
            <span className="yw-month-half yw-month-half--down" style={{ flex: down }}>
              {b.delta < 0 && <span className="yw-month-down" style={height(b.bar, down)} />}
            </span>
          </span>
        ))}
      </div>
      <dl className="yw-rows">
        <div>
          <dt>{fMonth(m.best.ym, 'long', 'never')}</dt>
          <Dd>{signedMoney(m.best.delta)}</Dd>
        </div>
        <div>
          <dt>{t(hardest, { month: fMonth(m.hardest.ym, 'long', 'never') })}</dt>
          <Dd>{signedMoney(m.hardest.delta)}</Dd>
        </div>
        {m.savings_rate_pct != null && (
          <div>
            <dt>{t('wrap.months.kept')}</dt>
            <Dd>{wrapPct(m.savings_rate_pct)}</Dd>
          </div>
        )}
      </dl>
    </Card>
  )
}

const Dd = ({ children }: { children: ReactNode }) => (
  <dd>
    <Money>{children}</Money>
  </dd>
)

export function SpendingCard({ w }: { w: YearWrap }) {
  const t = useT()
  const s = w.spending
  if (!s) return null
  const top = s.categories[0]
  return (
    <Card
      title={
        top ? t('wrap.spending.title', { category: top.label }) : t('wrap.spending.titlePlain')
      }
    >
      <ul className="yw-parts">
        {s.categories.map((c) => (
          <li key={c.label} className="yw-part">
            <span className="yw-part-name">{c.label}</span>
            <span className="yw-part-amount">
              <Money>{fBaseWhole(c.amount)}</Money> · <Money>{wrapPct(c.pct)}</Money>
            </span>
            <span className="yw-track" aria-hidden="true">
              <span className="yw-bar" style={{ width: `${c.pct}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <p className="yw-total">
        <span>{t('wrap.spending.total')}</span>
        <Money>{fBaseWhole(s.total)}</Money>
      </p>
    </Card>
  )
}

export function InvestmentsCard({ w }: { w: YearWrap }) {
  const t = useT()
  const i = w.investments
  if (!i) return null
  return (
    <Card title={t('wrap.investments.title')}>
      {i.return_pct != null && (
        <>
          <Money as="div" className="yw-figure yw-figure--big">
            {wrapPct(i.return_pct, true)}
          </Money>
          <p className="yw-lead">{t('wrap.investments.return')}</p>
        </>
      )}
      <dl className="yw-rows">
        {i.benchmark && i.benchmark_pct != null && (
          <div>
            <dt>{t('wrap.investments.benchmark', { name: i.benchmark })}</dt>
            <dd>{wrapPct(i.benchmark_pct, true)}</dd>
          </div>
        )}
        {i.dividends != null && (
          <div>
            <dt>{t('wrap.investments.dividends')}</dt>
            <Dd>{fBaseWhole(i.dividends)}</Dd>
          </div>
        )}
      </dl>
    </Card>
  )
}

export function FactsCard({ w }: { w: YearWrap }) {
  const t = useT()
  return (
    <Card title={t('wrap.facts.title')}>
      <ul className="yw-facts">
        {w.facts.map((f) => {
          const { figure, line } = factText(f, t)
          return (
            <li key={f.code}>
              <strong>{figure}</strong>
              <span>{line}</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function NextCard({ w, onAskLucius }: { w: YearWrap; onAskLucius?: () => void }) {
  const t = useT()
  return (
    <Card title={t('wrap.next.title', { year: w.year + 1 })}>
      <ol className="yw-next">
        {w.suggestions.map((s) => {
          const { title, body } = suggestionText(s, t)
          return (
            <li key={s.code}>
              <strong>{title}</strong>
              <span>
                <MaskedText>{body}</MaskedText>
              </span>
            </li>
          )
        })}
      </ol>
      {onAskLucius && (
        <Button variant="secondary" onClick={onAskLucius}>
          {t('wrap.next.ask')}
        </Button>
      )}
    </Card>
  )
}
