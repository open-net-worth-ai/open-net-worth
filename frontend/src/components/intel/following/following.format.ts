import { fCompact, fCompactAmount, fDate, monthWord } from '../../../utils/format'
import { t as tr } from '../../../i18n'
import type {
  FollowModel,
  LastTrade,
  ModelHolding,
  OptionContract,
} from '../../../api/followedPortfolios'

// The spec's rule says days below 60, but its own acceptance entry and wireframe read
// "88 days ago", so days run to the 120 mark, past a quarter's filing lag.
const DAYS_LIMIT = 120

/** An exchange as a reader names it: Yahoo's market tiers ("NasdaqGS") are just Nasdaq. */
export function exchangeLabel(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  if (/^nasdaq/i.test(raw)) return 'Nasdaq'
  if (/^nyse\s*arca$/i.test(raw)) return 'NYSE Arca'
  if (/^nyse\s*american$/i.test(raw)) return 'NYSE American'
  return raw
}

export function ageText(days: number | null | undefined): string {
  if (days == null) return ''
  if (days <= 0) return tr('intel.following.age.today')
  if (days === 1) return tr('intel.following.age.yesterday')
  if (days < DAYS_LIMIT) return tr('intel.following.age.days', { n: days })
  if (days < 730) return tr('intel.following.age.months', { n: Math.round(days / 30) })
  return tr('intel.following.age.years', { n: Math.floor(days / 365) })
}

export const shortDate = (d: string) => fDate(d, 'short', 'always')

const usd = (n: number) => fCompactAmount(Math.abs(n), 'USD')

export function tradeLine(t: LastTrade): string {
  const side = t.side === 'buy' ? 'buy' : t.side === 'sell' ? 'sell' : 'exchange'
  const what = t.option ? `${side}.${t.option.right === 'call' ? 'call' : 'put'}` : side
  return tr(`intel.following.tradeLine.${what}`, {
    day: shortDate(t.date),
    low: usd(t.amount_low),
    high: usd(t.amount_high),
  })
}

/** "Call $150 Jan 2027": a contract in a chip. */
export function contractLabel(c: OptionContract): string {
  const [y, m] = c.expiry.split('-')
  return tr(`intel.following.contractLabel.${c.right === 'call' ? 'call' : 'put'}`, {
    strike: c.strike.toLocaleString('en-US'),
    month: monthWord(Number(m), 'short'),
    year: y ?? '',
  })
}

/** "20 calls, $150 strike, expiring Jan 15, 2027": the contract in full. */
export function contractWords(c: OptionContract): string {
  return tr(`intel.following.contractWords.${c.right === 'call' ? 'call' : 'put'}`, {
    count: c.contracts,
    n: c.contracts.toLocaleString('en-US'),
    strike: c.strike.toLocaleString('en-US'),
    expiry: shortDate(c.expiry),
  })
}

/** "+12.4%", "−3.1%", or "—" when unknown. `unit` swaps the sign for points ("+3.2 pts"). */
export function signedPct(n: number | null | undefined, unit: '%' | 'pts' = '%'): string {
  if (n == null || Number.isNaN(n)) return '—'
  const body = Math.abs(n * 100).toFixed(1)
  return `${n >= 0 ? '+' : '−'}${body}${unit === '%' ? '%' : ` ${tr('intel.following.pts')}`}`
}

export const toneOf = (n: number | null | undefined): 'up' | 'down' | 'flat' =>
  n == null || Number.isNaN(n) || n === 0 ? 'flat' : n > 0 ? 'up' : 'down'

/** ", 280M shares" for a fund holding; nothing for a member, who reports no share counts. */
export const sharesText = (h: ModelHolding): string =>
  h.shares ? `, ${tr('intel.following.sharesCount', { shares: fCompact(h.shares) })}` : ''

/** The position's size in dollars at the quarter-end price the filing implies. */
export function sharesTitle(h: ModelHolding, model: FollowModel): string | undefined {
  if (!h.shares || !h.price) return undefined
  return tr('intel.following.sharesTitle', {
    shares: fCompact(h.shares),
    value: usd(h.shares * h.price),
    day: shortDate(model.as_of),
    price: fCompactAmount(h.price, 'USD'),
  })
}

/** A card move's small figure: a share change ("+45%") or a member's trade day ("Jul 28"). */
export function moveDetail(detail: string | number | null): string {
  if (detail == null) return ''
  if (typeof detail === 'number')
    return `${detail >= 0 ? '+' : '−'}${Math.round(Math.abs(detail) * 100)}%`
  return shortDate(detail).replace(/, \d{4}$/, '')
}

/** A filing's issuer name as a person would say it: "Acme Corp. - Class A Common Stock" and
 *  "Acme Corp /New/" are both "Acme Corp". Display only — the stored name is untouched. */
export function companyName(raw: string): string {
  const cleaned = raw
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s*\/[A-Za-z]{1,6}\/?\s*$/, '')
    .replace(/\s+(Class [A-Z]\s+)?(Common|Ordinary) (Stock|Shares)$/i, '')
    .replace(/[.,]+$/, '')
    .trim()
  return cleaned || raw
}

/** Two rows with one company name are two share classes (Alphabet's A and C): name the class
 *  on those rows only, so they never read as a duplicate. */
export function nameClasses<T extends { name: string; shareClass?: string | null }>(
  rows: T[],
): T[] {
  const count = new Map<string, number>()
  for (const r of rows) count.set(r.name, (count.get(r.name) ?? 0) + 1)
  return rows.map((r) =>
    (count.get(r.name) ?? 0) > 1 && r.shareClass
      ? { ...r, name: `${r.name} Class ${r.shareClass}` }
      : r,
  )
}
