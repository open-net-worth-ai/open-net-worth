// Pure helpers behind the connector "Accounts" list: the row shape the server sends, how rows
// group by their suggested account type, and what "Add" seeds the account form with.
import { LIABILITY_TYPES, TYPE_ORDER, type AccountType } from '../accounts/categories'
import type { AccountPrefill } from '../accounts/types'

export interface ProviderAccountRow {
  provider_account_id: string
  name: string
  mask: string
  currency: string
  // The bank's balances in the book's own terms, each null when the bank doesn't send it:
  // balance = settled + pending (working), cleared_balance = settled only, available_to_spend =
  // overdraft or credit included. A bank with one undivided figure (Plaid) sends only balance.
  balance: number | null
  cleared_balance?: number | null
  available_to_spend?: number | null
  // The provider's suggested app account type (one of the seven), or null.
  account_type: AccountType | null
  // The bank the account sits at, when one connector links several (Plaid); else null.
  institution?: string | null
  linked_account_id: string | null
  // Linked here, but the bank no longer lists it (closed, or the bank was linked again).
  not_listed?: boolean
  // Linked here, at a bank that couldn't be read just now (an expired sign-in, an outage).
  unread?: boolean
  // A card's credit limit (the bank's, else the linked account's), and whether its balance is
  // money the card HOLDS — worked out on the server by the same rule the balance check reads.
  credit_limit?: number | null
  in_credit?: boolean
}

export interface RowGroup {
  key: string
  /** The heading's message key; `''` for the one unlabelled group. */
  labelKey: string
  rows: ProviderAccountRow[]
}

/** Each suggested type's group heading, as a message key. */
const GROUP_LABEL_KEYS: Record<AccountType, string> = {
  cash: 'connectors.accountRows.groupCash',
  fixed_deposit: 'connectors.accountRows.groupFixedDeposit',
  investment: 'connectors.accountRows.groupInvestment',
  retirement: 'connectors.accountRows.groupRetirement',
  receivable: 'connectors.accountRows.groupReceivable',
  credit: 'connectors.accountRows.groupCredit',
  loan: 'connectors.accountRows.groupLoan',
}

/** Rows grouped by suggested type, in the app's type order; untyped rows last as "Other".
 *  A provider that suggests no types at all gets ONE unlabelled group — headings that all
 *  say "Other" would only add noise. */
export const GONE_GROUP = 'gone'
export const UNREAD_GROUP = 'unread'

export function groupRows(rows: ProviderAccountRow[]): RowGroup[] {
  const listed = rows.filter((r) => !r.not_listed && !r.unread)
  const tail: RowGroup[] = [
    {
      key: UNREAD_GROUP,
      labelKey: 'connectors.accountRows.groupUnread',
      rows: rows.filter((r) => r.unread),
    },
    {
      key: GONE_GROUP,
      labelKey: 'connectors.accountRows.groupGone',
      rows: rows.filter((r) => r.not_listed),
    },
  ]
  if (listed.every((r) => r.account_type == null)) {
    return [{ key: 'all', labelKey: '', rows: listed }, ...tail].filter((g) => g.rows.length > 0)
  }
  const groups: RowGroup[] = TYPE_ORDER.map((t) => ({
    key: t,
    labelKey: GROUP_LABEL_KEYS[t],
    rows: listed.filter((r) => r.account_type === t),
  }))
  groups.push({
    key: 'other',
    labelKey: 'connectors.accountRows.groupOther',
    rows: listed.filter((r) => r.account_type == null),
  })
  groups.push(...tail)
  return groups.filter((g) => g.rows.length > 0)
}

/** The one figure a row shows: the working balance, else the settled one. */
export function shownBalance(row: ProviderAccountRow): number | null {
  return row.balance ?? row.cleared_balance ?? null
}

/** A card or loan's balance is owed — unless the card is in credit, when it is held. */
export function isOwed(row: ProviderAccountRow): boolean {
  return row.account_type != null && LIABILITY_TYPES.has(row.account_type) && !row.in_credit
}

export function isHeld(row: ProviderAccountRow): boolean {
  return row.account_type === 'credit' && !!row.in_credit
}

/** The create form's seed for a provider account: its suggested type, and its balance in the
 *  form's terms — a card or loan's amount OWED is entered positive (the form signs it), and a
 *  provider may report it either way round. The balance comes ONLY with a known type: the form
 *  otherwise starts on Cash, where a card's prefilled debt would book as an asset. It is the
 *  SETTLED figure when the bank sends one: a bank sync books pending rows on top, uncleared.
 *  A card IN CREDIT starts at 0 owed: the form can only say owed, and its first import takes
 *  the bank's limit and then sets the money the card holds (``bank_data_sync/balances``). */
export function prefillFor(row: ProviderAccountRow, institution?: string): AccountPrefill {
  const start = isHeld(row) ? 0 : (row.cleared_balance ?? row.balance)
  return {
    type: row.account_type ?? undefined,
    name: row.name,
    currency: row.currency,
    lastFour: row.mask,
    // The bank — never the connector: "Plaid" is how the data arrives, not where the money is.
    // Unknown → left blank for the user to fill, rather than filing the account under "Plaid".
    institution: institution || row.institution || undefined,
    initial:
      start == null || row.account_type == null
        ? undefined
        : String(isOwed(row) ? Math.abs(start) : start),
  }
}

// A linked account filed under the provider placeholder (or nothing) while its bank has a name —
// see FileUnderBankFix.
export interface MisfileAccount {
  id: string
  name: string
  institution?: string | null
}

/** Linked accounts sitting under the placeholder, grouped by the bank they belong to. */
export function misfiled(
  rows: ProviderAccountRow[],
  accounts: MisfileAccount[],
  providerLabel: string,
): Map<string, MisfileAccount[]> {
  const byBank = new Map<string, MisfileAccount[]>()
  for (const row of rows) {
    const bank = (row.institution || '').trim()
    if (!bank || !row.linked_account_id) continue
    const acct = accounts.find((a) => a.id === row.linked_account_id)
    const current = (acct?.institution || '').trim()
    if (!acct || (current && current !== providerLabel) || current === bank) continue
    const list = byBank.get(bank) ?? []
    if (!list.some((a) => a.id === acct.id)) list.push(acct)
    byBank.set(bank, list)
  }
  return byBank
}

/** The institution a NEW account from this bank should go under: the one the bank's other
 *  linked accounts already use — the most common, if they differ — so a renamed institution
 *  ("Joint Chase") keeps every account at the bank in one group instead of a fresh "Chase"
 *  being minted beside it. The provider placeholder never counts. ``undefined`` when none of
 *  the bank's accounts is linked yet (the caller falls back to the bank's own name). */
export function bankInstitution(
  row: ProviderAccountRow,
  rows: ProviderAccountRow[],
  accounts: MisfileAccount[],
  providerLabel: string,
): string | undefined {
  const bank = (row.institution || '').trim()
  if (!bank) return undefined
  const counts = new Map<string, number>()
  for (const other of rows) {
    if ((other.institution || '').trim() !== bank || !other.linked_account_id) continue
    const inst = (accounts.find((a) => a.id === other.linked_account_id)?.institution || '').trim()
    if (!inst || inst === providerLabel) continue
    counts.set(inst, (counts.get(inst) ?? 0) + 1)
  }
  let best: string | undefined
  for (const [inst, n] of counts) if (best === undefined || n > (counts.get(best) ?? 0)) best = inst
  return best
}
