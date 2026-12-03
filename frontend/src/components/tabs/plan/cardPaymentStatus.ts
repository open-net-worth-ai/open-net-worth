// The status line of a card's payment detail (budgetCardPayment.tsx) — reads only the row's own
// server fields (owed / available_for_payment / underfunded); the one derived figure is the
// display-only gap between the balance and what's set aside.
import * as PD from './planData'
import type { LocalCat } from './useBudgetModel'
import { t } from '../../../i18n'

// Called while rendering (never at module load), so `t` reads the current language.

const fMoney = (n: number) => PD.fBaseCents(n)

export type Status = {
  tone: 'warn' | 'good' | 'muted'
  title: string
  text: string
  /** What assigning would cover the whole balance — 0 when nothing is short. */
  toAssign: number
  /** Paid past what was set aside: the smaller fix that only brings the row back to zero. */
  clearRed?: number
  /** Plain-language reason for the shortfall (owner, 2026-09-28: "we should have the
   * explanation", after YNAB's "Why is my payment underfunded?"). */
  why?: string
}

export function cardPaymentStatus(c: LocalCat): Status {
  const owed = c.paymentOwed ?? 0
  const avail = c.availableForPayment ?? 0
  const under = c.paymentUnderfunded ?? 0
  const gap = Math.max(0, owed - avail)
  const toAssign = Math.round(gap * 100) / 100
  if (avail < -0.005)
    return {
      tone: 'warn',
      title: t('plan.cardPaymentStatus.overpaidTitle'),
      // Both figures, and how they add up (owner, 2026-09-28: a small overpayment beside a much
      // larger "more needed" read as a contradiction).
      text: t('plan.cardPaymentStatus.overpaidText', {
        over: fMoney(-avail),
        owed: fMoney(owed),
        toAssign: fMoney(toAssign),
      }),
      toAssign,
      clearRed: Math.round(-avail * 100) / 100,
      why: t('plan.cardPaymentStatus.overpaidWhy', { over: fMoney(-avail) }),
    }
  if (under > 0.005)
    return {
      tone: 'warn',
      title: t('plan.cardPaymentStatus.underfundedTitle'),
      text: t('plan.cardPaymentStatus.underfundedText', { amount: fMoney(under) }),
      toAssign: Math.round(under * 100) / 100,
      why: t('plan.cardPaymentStatus.underfundedWhy'),
    }
  if (owed <= 0.005)
    return {
      tone: 'muted',
      title: t('plan.cardPaymentStatus.nothingOwedTitle'),
      text: t('plan.cardPaymentStatus.nothingOwedText'),
      toAssign: 0,
    }
  if (gap > 0.005)
    return {
      tone: 'good',
      title: t('plan.cardPaymentStatus.coveredTitle'),
      text: t('plan.cardPaymentStatus.coveredText', { amount: fMoney(gap) }),
      toAssign,
    }
  return {
    tone: 'good',
    title: t('plan.cardPaymentStatus.fundedTitle'),
    text: t('plan.cardPaymentStatus.fundedText'),
    toAssign: 0,
  }
}
