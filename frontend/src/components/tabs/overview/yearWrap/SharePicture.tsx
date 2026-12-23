// The picture the owner shares: a fixed 360×640 frame in the app's own theme, saved at 1080×1920. Out of the box it
// says how net worth changed and why in percentages only — no amount, no payee, no account.
import { LuciusMark } from '../../../../ui/icons'
import { useT } from '../../../../i18n'
import { fDate } from '../../../../utils/format'
import type { YearWrap } from './types'
import { factText, signedMoney, wrapPct } from './wrapCopy'
import { shareFact, type ShareChoices } from './wrapStory'
import { YearRing } from './YearRing'

export function SharePicture({ w, choices }: { w: YearWrap; choices: ShareChoices }) {
  const t = useT()
  const nw = w.net_worth
  if (!nw) return null
  const fact = shareFact(w, choices.names)
  const told = fact && factText(fact, t)
  const headline = choices.amounts
    ? signedMoney(nw.delta)
    : nw.pct != null
      ? wrapPct(nw.pct, true)
      : null
  // Without a percentage to give, the picture still says which way, and leaves the parts out.
  const parts = nw.parts.filter((p) => (choices.amounts ? p.amount : p.points))
  return (
    <div className="yw-share">
      <p className="yw-share-kicker">{t('wrap.share.kicker', { year: w.year })}</p>
      <div className="yw-share-ring">
        <YearRing year={w.year} months={w.months} />
        <span className="yw-share-year">{w.year}</span>
      </div>
      {headline && <p className={`yw-share-headline yw-change--${nw.direction}`}>{headline}</p>}
      <p className="yw-share-line">{t(`wrap.share.${nw.direction}`)}</p>
      <ul className="yw-share-parts">
        {parts.map((p) => (
          <li key={p.key}>
            <span>{t(`wrap.part.${p.key}`)}</span>
            <strong>
              {choices.amounts ? signedMoney(p.amount) : wrapPct(p.points ?? 0, true)}
            </strong>
          </li>
        ))}
      </ul>
      {told && (
        <p className="yw-share-fact">
          <strong>{told.figure}</strong> {told.line}
        </p>
      )}
      <p className="yw-share-foot">
        <LuciusMark size={14} aria-hidden="true" />
        <span>opennetworth.ai</span> {/* i18n-ignore */}
        {(!w.final || w.partial) && (
          <span className="yw-share-dates">
            {fDate(w.from, 'short', 'never')} – {fDate(w.to, 'short', 'never')}
          </span>
        )}
      </p>
    </div>
  )
}
