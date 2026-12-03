// One wording for an investment thesis's fields, used by ThesisEditor (the one form) and ThesisView
// (the one read view) — both shown on the asset page's Your Thesis card and in the alerts screen's
// Why you're watching.
import type { InvestmentThesis } from '../../types/assetDetail'
import { numberSeparators, parseExact } from '../ui/amountText'
import { getNumberLocale } from '../../utils/format'
import { t, type MessageKey } from '../../i18n'

export type Role = NonNullable<InvestmentThesis['role']>

/** The roles; label and help are catalog KEYS, translated where they render. */
export const ROLES: { value: Role; labelKey: MessageKey; helpKey: MessageKey }[] = [
  { value: 'core', labelKey: 'intel.thesis.role.core', helpKey: 'intel.thesis.role.coreHelp' },
  {
    value: 'satellite',
    labelKey: 'intel.thesis.role.satellite',
    helpKey: 'intel.thesis.role.satelliteHelp',
  },
  {
    value: 'speculative',
    labelKey: 'intel.thesis.role.speculative',
    helpKey: 'intel.thesis.role.speculativeHelp',
  },
]

export type PriceKey = 'stop_below' | 'buy_below' | 'buy_above' | 'fair_value' | 'trim_above'

/** Each price field's label — catalog KEYS, translated where they render. */
export const PRICE_LABELS: Record<PriceKey, MessageKey> = {
  stop_below: 'intel.thesis.price.stopBelow',
  trim_above: 'intel.thesis.price.trimAbove',
  buy_below: 'intel.thesis.price.buyBelow',
  buy_above: 'intel.thesis.price.buyAbove',
  fair_value: 'intel.thesis.price.fairValue',
}

export const reasonLabel = (held: boolean): string =>
  held ? t('intel.thesis.reason.held') : t('intel.thesis.reason.watched')

export const reasonExample = (held: boolean): string =>
  held ? t('intel.thesis.reason.heldExample') : t('intel.thesis.reason.watchedExample')

export const BREAKS_IF_LABEL: MessageKey = 'intel.thesis.breaksIf'
export const BREAKS_IF_EXAMPLE: MessageKey = 'intel.thesis.breaksIfExample'

// Thesis prices are per share or per coin, so they're read and written in the user's own number
// format (the same marks MoneyField uses) but never rounded to cents: a coin's 0.00001234 is the
// price itself.

/** What a price box keeps of a keystroke or paste: digits, the format's group mark (and spaces)
 *  and one decimal mark — letters never reach the field. */
export const priceText = (s: string): string => {
  const { group, decimal } = numberSeparators()
  const kept = [...s].filter((c) => /[\d\s]/.test(c) || c === group || c === decimal).join('')
  const [whole = '', ...rest] = kept.split(decimal)
  return rest.length ? `${whole}${decimal}${rest.join('')}` : whole
}

/** A typed price as a number, or null when blank, unreadable or not positive. */
export const parsePrice = (s: string): number | null => {
  const text = s.trim()
  if (!text) return null
  const v = parseExact(text, [])
  return v != null && v > 0 ? v : null
}

/** A stored price written in the user's number format, grouped, with every decimal it has. */
export const formatPrice = (v: number): string =>
  new Intl.NumberFormat(getNumberLocale(), { maximumFractionDigits: 20 }).format(v)

/** A typed price regrouped for a box the user has left. Text that can't be read is returned as
 *  typed, so the error the editor shows still points at it. */
export const groupPrice = (s: string): string => {
  const v = parsePrice(s)
  return v == null ? s : formatPrice(v)
}

export interface ThesisLevel {
  key: 'stop' | 'zone' | 'fair' | 'trim'
  label: string
  value: string
  at: number
}

/** The thesis's price levels in reading order; stop and trim belong to a holding only. */
export function thesisLevels(
  thesis: InvestmentThesis,
  held: boolean,
  fmt: (v: number) => string,
): ThesisLevel[] {
  const out: ThesisLevel[] = []
  if (held && thesis.stop_below != null)
    out.push({
      key: 'stop',
      label: t('intel.thesis.price.stopBelow'),
      value: fmt(thesis.stop_below),
      at: thesis.stop_below,
    })
  if (thesis.buy_below != null)
    out.push({
      key: 'zone',
      label: t('intel.thesis.price.buyZone'),
      value:
        thesis.buy_above != null
          ? `${fmt(thesis.buy_above)}–${fmt(thesis.buy_below)}`
          : `≤ ${fmt(thesis.buy_below)}`,
      at: thesis.buy_below,
    })
  if (thesis.fair_value != null)
    out.push({
      key: 'fair',
      label: t('intel.thesis.price.fairValue'),
      value: fmt(thesis.fair_value),
      at: thesis.fair_value,
    })
  if (held && thesis.trim_above != null)
    out.push({
      key: 'trim',
      label: t('intel.thesis.price.trimAbove'),
      value: fmt(thesis.trim_above),
      at: thesis.trim_above,
    })
  return out
}

/** The role a holding's thesis names — watched stocks have none. */
export const thesisRole = (thesis: InvestmentThesis | null, held: boolean) =>
  held && thesis?.role ? ROLES.find((r) => r.value === thesis.role) : undefined

/** Whether a thesis has anything worth a read view — a role alone doesn't. */
export const thesisHasContent = (thesis: InvestmentThesis | null, held: boolean): boolean =>
  !!thesis &&
  (!!thesis.reason || (held && !!thesis.breaks_if) || thesisLevels(thesis, held, String).length > 0)
