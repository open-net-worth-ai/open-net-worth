// Pure "not happening" impact-line text builder (detail3.jsx's `Actions` component's inline
// JSX, ported to a plain-text pure function so it's unit-testable) — the plain-language
// consequence shown when an action is marked as not going to happen, keyed off its ROLE
// (inflow/outflow/prep, see utils/commitments.ts's `actionRole`).
import type { CommitmentAction } from '../../../types/commitments'
import { actionRole, daysUntil, fmtDay } from '../../../utils/commitments'
import { fBase, fCurrency } from '../../../utils/format'
import { t as translateNow, type TFunction } from '../../../i18n'

export interface ImpactContext {
  /** The render's translator; defaults to the current language. */
  t?: TFunction
  commitmentName: string
  action: CommitmentAction
  /** The base value of the funding source this action unlocks (action.funding_id), when it
   *  resolves to a real, still-live source — null when the action carries no funding_id, or
   *  the source can't be found. */
  fundingAmountBase: number | null
}

function leadTime(days: number, t: TFunction): string {
  if (days >= 60) return t('commitments.impact.months', { count: Math.round(days / 30) })
  if (days >= 25) return t('commitments.impact.weeks', { count: Math.round(days / 7) })
  return t('commitments.impact.days', { count: days })
}

/** Builds the plain-language consequence sentence for an action marked "not happening". */
export function buildImpactLine({
  t = translateNow,
  commitmentName,
  action,
  fundingAmountBase,
}: ImpactContext): string {
  const role = actionRole(action)
  const dLeft = action.due_date ? daysUntil(action.due_date) : null
  const ahead = dLeft != null && dLeft > 0

  if (role === 'inflow') {
    if (fundingAmountBase != null) {
      const vars = { amount: fBase(fundingAmountBase), name: commitmentName }
      return ahead
        ? t('commitments.impact.inflowFundedAhead', { ...vars, lead: leadTime(dLeft as number, t) })
        : t('commitments.impact.inflowFunded', vars)
    }
    const amtNative = action.amount != null ? fCurrency(action.amount, action.currency) : null
    const amtSuffix = amtNative ? t('commitments.impact.ofAmount', { amount: amtNative }) : ''
    const whenSuffix =
      ahead && action.due_date
        ? t('commitments.impact.aroundDate', { date: fmtDay(action.due_date) })
        : ''
    return t('commitments.impact.inflow', {
      amount: amtSuffix,
      name: commitmentName,
      when: whenSuffix,
    })
  }
  if (role === 'outflow') {
    return t('commitments.impact.outflow', { name: commitmentName })
  }
  return t('commitments.impact.prep', { name: commitmentName })
}

/** The short PRE-decision hint next to the "Not happening" button (before it's clicked) —
 *  distinct, shorter copy from `buildImpactLine`'s post-decision consequence sentence. */
export function buildDidntHint(
  action: CommitmentAction,
  fundingAmountBase: number | null,
  t: TFunction = translateNow,
): string {
  const role = actionRole(action)
  if (role === 'inflow' && fundingAmountBase != null) {
    return t('commitments.impact.hintPulls', { amount: fBase(fundingAmountBase) })
  }
  if (role === 'inflow') return t('commitments.impact.hintInflow')
  if (role === 'outflow') return t('commitments.impact.hintOutflow')
  return t('commitments.impact.hintPrep')
}
