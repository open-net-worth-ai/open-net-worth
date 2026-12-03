import type { BriefOpinion } from '../../types/intelDigest'
import { useT } from '../../i18n'

const LEAN_KEY: Record<NonNullable<BriefOpinion['lean']>, string> = {
  bullish: 'intel.opinion.leansBullish',
  bearish: 'intel.opinion.leansBearish',
  neutral: 'intel.opinion.leansNeutral',
}

const LEAN_TONE: Record<NonNullable<BriefOpinion['lean']>, string> = {
  bullish: 'intel-opinion-lean--bull',
  bearish: 'intel-opinion-lean--bear',
  neutral: '',
}

/** Lucius's lean and suggestion, when the user's opinion level (Settings › Intelligence) allows
 *  them — always labelled as Lucius's view, never advice. Renders nothing at the information
 *  level, where neither field is written. */
export function OpinionLine({ opinion }: { opinion: BriefOpinion | null | undefined }) {
  const t = useT()
  if (!opinion || (!opinion.lean && !opinion.suggestion)) return null
  return (
    <div className="intel-opinion">
      {opinion.lean && (
        <p className="intel-opinion-row">
          <span className={`intel-opinion-lean ${LEAN_TONE[opinion.lean]}`.trim()}>
            {t(LEAN_KEY[opinion.lean])}
          </span>
          {opinion.lean_reason && <span>{opinion.lean_reason}</span>}
        </p>
      )}
      {opinion.suggestion && (
        <p className="intel-opinion-row">
          <span className="intel-opinion-label">{t('intel.opinion.luciusSuggests')}</span>
          <span>{opinion.suggestion}</span>
        </p>
      )}
      <p className="intel-opinion-note">{t('intel.opinion.notAdvice')}</p>
    </div>
  )
}
