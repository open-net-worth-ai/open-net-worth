// How the Accounts sidebar is arranged: the sort, institution grouping, and the owner's order.
// The server stores one arrangement for every device and returns accounts already in it
// (backend/services/account_arrangement.py); this module lays the same choice out as rows, so a
// drag or a new sort shows at once.

import { accountValue } from './data'
import type { Account } from './types'

export type AccountSort = 'order' | 'name' | 'balance'

export interface Arrangement {
  sort: AccountSort
  group_by_institution: boolean
  /** Account ids across every type. Empty until the owner first moves something. */
  order: string[]
}

export const DEFAULT_ARRANGEMENT: Arrangement = {
  sort: 'order',
  group_by_institution: true,
  order: [],
}

/** Whether a response really is an arrangement. Anything else leaves the list as it always was. */
export function isArrangement(raw: unknown): raw is Arrangement {
  const a = raw as Partial<Arrangement> | null | undefined
  return (
    typeof a?.group_by_institution === 'boolean' &&
    Array.isArray(a.order) &&
    (a.sort === 'order' || a.sort === 'name' || a.sort === 'balance')
  )
}

/** One row of a type's list: an account, or an institution holding two or more of them. */
export type AccountUnit =
  | { kind: 'account'; id: string; account: Account }
  | { kind: 'institution'; id: string; name: string; accounts: Account[] }

const members = (u: AccountUnit) => (u.kind === 'account' ? [u.account] : u.accounts)
const unitName = (u: AccountUnit) => (u.kind === 'account' ? u.account.name : u.name)
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' })
/** A debt counts by its size, so the largest loan leads its group. */
const size = (accounts: Account[]) =>
  Math.abs(accounts.reduce((sum, a) => sum + accountValue(a), 0))

function sortAccounts(accounts: Account[], { sort, order }: Arrangement): Account[] {
  if (sort === 'name') return [...accounts].sort((a, b) => byName(a.name, b.name))
  if (sort === 'balance') return [...accounts].sort((a, b) => size([b]) - size([a]))
  const rank = new Map(order.map((id, i) => [id, i]))
  const at = (a: Account) => rank.get(a.id) ?? order.length
  return [...accounts].sort((a, b) => at(a) - at(b))
}

/** One type's rows, in order. An institution sits where its first account sits. */
export function arrangeType(accounts: Account[], arrangement: Arrangement): AccountUnit[] {
  const sorted = sortAccounts(accounts, arrangement)
  const single = (account: Account): AccountUnit => ({ kind: 'account', id: account.id, account })
  if (!arrangement.group_by_institution) return sorted.map(single)

  const held = new Map<string, Account[]>()
  for (const a of sorted) {
    if (a.institution) held.set(a.institution, [...(held.get(a.institution) ?? []), a])
  }
  const units: AccountUnit[] = []
  const placed = new Set<string>()
  for (const a of sorted) {
    const together = a.institution ? held.get(a.institution)! : []
    if (together.length < 2) units.push(single(a))
    else if (!placed.has(a.institution)) {
      placed.add(a.institution)
      units.push({
        kind: 'institution',
        id: `institution:${a.institution}`,
        name: a.institution,
        accounts: together,
      })
    }
  }
  if (arrangement.sort === 'name') return units.sort((a, b) => byName(unitName(a), unitName(b)))
  if (arrangement.sort === 'balance')
    return units.sort((a, b) => size(members(b)) - size(members(a)))
  return arrangement.order.length ? units : untouchedOrder(units)
}

/** Before the first move: accounts with no institution, then lone ones, then the folded ones. */
function untouchedOrder(units: AccountUnit[]): AccountUnit[] {
  const place = (u: AccountUnit) => (u.kind === 'institution' ? 2 : u.account.institution ? 1 : 0)
  return units.sort((a, b) => place(a) - place(b))
}

export const unitIds = (units: AccountUnit[]): string[] =>
  units.flatMap((u) => members(u).map((a) => a.id))

/** `items` with the one at `from` moved to `to`; the same array when nothing moves. */
export function moved<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const out = [...items]
  out.splice(to, 0, ...out.splice(from, 1))
  return out
}
