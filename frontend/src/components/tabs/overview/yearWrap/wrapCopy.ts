// The wrap's sentences: the server sends a code and its figures, the words are chosen here.
import { getLocale, type TFunction } from '../../../../i18n'
import { fBaseWhole, fDate, getNumberLocale } from '../../../../utils/format'
import type { WrapFact, WrapSuggestion, YearWrap } from './types'

/** "19.6%", or "+19.6%" / "−4%" when signed. */
export function wrapPct(value: number, signed = false): string {
  const n = value.toLocaleString(getNumberLocale(), {
    maximumFractionDigits: 1,
    signDisplay: signed ? 'exceptZero' : 'auto',
  })
  return `${n}%`
}

export const signedMoney = (n: number): string => (n > 0 ? `+${fBaseWhole(n)}` : fBaseWhole(n))

/** Why it moved, in one line. A year that fell is explained, never cheered or mourned. */
export function driverLine(nw: NonNullable<YearWrap['net_worth']>, t: TFunction): string {
  if (nw.direction === 'flat' || !nw.driver) return t('wrap.why.flat')
  if (nw.direction === 'up') return t(`wrap.why.up.${nw.driver}`)
  const saving = nw.parts.find((p) => p.key === 'saving')
  if (nw.driver === 'markets') {
    return saving && saving.amount > 0
      ? t('wrap.why.down.marketsSaved')
      : t('wrap.why.down.markets')
  }
  return nw.driver === 'saving' ? t('wrap.why.down.saving') : t('wrap.why.flat')
}

/** 0 = Monday, as the server counts. 1 January 2024 was a Monday. */
export function weekdayName(weekday: number): string {
  const name = new Date(2024, 0, 1 + weekday).toLocaleDateString(getLocale(), { weekday: 'long' })
  return name.charAt(0).toLocaleUpperCase(getLocale()) + name.slice(1)
}

/** A fact as its big figure and the line under it. */
export function factText(fact: WrapFact, t: TFunction): { figure: string; line: string } {
  switch (fact.code) {
    case 'top_payee':
      return {
        figure: t('wrap.fact.times', { count: fact.count }),
        line: t('wrap.fact.topPayee', { name: fact.name }),
      }
    case 'busiest_weekday':
      return {
        figure: weekdayName(fact.weekday),
        line: t('wrap.fact.busiestWeekday', { count: fact.count }),
      }
    case 'no_spend_streak':
      return {
        figure: t('wrap.fact.days', { count: fact.count }),
        line: t('wrap.fact.noSpendStreak', { from: fDate(fact.from), to: fDate(fact.to) }),
      }
    case 'no_spend_days':
      return {
        figure: t('wrap.fact.days', { count: fact.count }),
        line: t('wrap.fact.noSpendDays'),
      }
    case 'new_highs':
      return {
        figure: t('wrap.fact.months', { count: fact.count }),
        line: t('wrap.fact.newHighs'),
      }
    case 'currencies':
      return {
        figure: t('wrap.fact.currencyCount', { count: fact.count }),
        line: t('wrap.fact.currencies'),
      }
  }
}

export function suggestionText(s: WrapSuggestion, t: TFunction): { title: string; body: string } {
  const text = (code: string, vars?: Record<string, string | number>) => ({
    title: t(`wrap.next.${code}.title`, vars),
    body: t(`wrap.next.${code}.body`, vars),
  })
  switch (s.code) {
    case 'overspent':
      return text('overspent', { amount: fBaseWhole(s.amount) })
    case 'one_more_point':
      return text('onePoint', { amount: fBaseWhole(s.amount) })
    case 'thin_buffer':
      return text('buffer', { months: s.months.toLocaleString(getNumberLocale()) })
    case 'category_grew':
      return text('categoryGrew', {
        label: s.label,
        before: fBaseWhole(s.before),
        after: fBaseWhole(s.after),
      })
    case 'uncategorized':
      return text('uncategorized', { count: s.count })
  }
}
