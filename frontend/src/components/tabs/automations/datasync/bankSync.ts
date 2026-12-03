import { authFetch } from '../../../../api/client'
import { invalidateQueryCache, useQueryCache } from '../../../../state/queryCache'
import { detailOf, type RunSummary } from '../../imports/runs'
import { t } from '../../../../i18n'

// Bank sync without AI (ADR 2026-11-13): a bank connector's rows booked by fixed rules, its
// schedule, read budget and review list. Every read goes through the shared query cache; a write
// here revalidates every bank-sync read.

export type BankSyncMode = 'off' | 'data'

/** Where setup stands: tick accounts → bring in history → turn the sync on → done. */
export type BankSyncStage = 'accounts' | 'history' | 'sync' | 'done'

export interface BankSyncAccount {
  account_id: string
  name: string
  /** The bank it's at — one connector can hold several. */
  bank?: string
  /** What the bank calls the account. */
  bank_name: string
  mask: string
  sync: boolean
  /** Reads left in the bank's rolling 24 h limit; null when the bank sets none. */
  reads_left: number | null
  next_read_at: string | null
  /** Anything from this bank is booked here yet (its history came in). */
  imported: boolean
  /** The book account's currency. */
  currency?: string
  /** What the bank last said this account holds, beside the book's cleared balance (signed as
   *  the book holds it: a card's debt negative). `differs`: they don't agree. */
  bank_balance?: number | null
  cleared_balance?: number | null
  /** `needs_limit`: a card whose bank sent only the credit left on it — never used as what is
   *  owed; with the card's credit limit set, the balance owed is worked out from it. */
  balance_state?: 'match' | 'differs' | 'needs_limit' | null
  /** The book account's own last digits. */
  last_four?: string
  /** How many of its transactions came from this bank, counted in the book. */
  booked?: number
  /** How many of them are still pending at the bank (booked uncleared). */
  booked_pending?: number
  /** The dates of the first and last of them (ISO days). */
  booked_from?: string | null
  booked_to?: string | null
  /** When the bank's access for this app ends (European banks grant it for a set time). */
  access_ends_at?: string | null
  access_ended?: boolean
  /** It ends within two weeks: the page asks for a renewal now (the server decides when). */
  access_renew_soon?: boolean
  /** How the last read of THIS account went (`ok`, `reconnect_needed`, …) and, if it wasn't
   *  read, why. Null before any run read it. */
  read_status?: string | null
  read_error?: string | null
}

export interface BankSyncStatus {
  provider: string
  label: string
  mode: BankSyncMode
  ready: boolean
  lucius_followup: boolean
  /** Its connector is set up. A bank that isn't is offered under "Add a data sync". */
  connected?: boolean
  interval_hours: number
  /** The schedules this bank may run on (a daily read limit rules out the frequent ones). */
  intervals?: number[]
  daily_reads: number | null
  last_run: RunSummary | null
  next_run_at: string | null
  last_status: string | null
  last_error: string | null
  running: boolean
  to_review: number
  accounts?: BankSyncAccount[]
  /** How far back a first import reaches (the history the bank serves). */
  history_days?: number
  stage?: BankSyncStage
}

export type ReviewKind =
  | 'modified'
  | 'vanished'
  | 'posted'
  | 'duplicate'
  | 'undone'
  | 'transfer_pair'

export interface BankRowView {
  date?: string
  amount?: number
  currency?: string
  description?: string
  /** What a purchase in another currency cost there (a bank row only). */
  original_amount?: number | null
  original_currency?: string | null
}

export interface BankReview {
  id: string
  provider: string
  provider_label: string
  kind: ReviewKind
  ref: string
  txn_id: string | null
  created_at: string
  /** Sent back with a decision: a newer version of the item is refused. */
  updated_at: string
  detail: {
    before?: BankRowView
    after?: BankRowView
    current?: BankRowView | null
    row?: BankRowView
    user_edited?: boolean
    reason?: string
    /** A row held back because the sync that booked it was undone: Book again, or Dismiss. */
    undone?: boolean
    /** A card payment's other bank row: both are booked again together, as one transfer. */
    pair?: BankRowView
    /** kind 'transfer_pair': the paying side, already in the book (`current` is the other). */
    other?: BankRowView | null
    /** kind 'undone': every row of the sync you undid, held back as ONE decision. */
    rows?: BankUndoneRow[]
    /** kind 'undone': when that sync ran. */
    run_at?: string
  }
}

/** One row of an undone sync: a card payment's two bank rows are one entry (`pair`). */
export interface BankUndoneRow {
  /** The bank's refs; the first books just this row again. */
  refs: string[]
  row: BankRowView
  pair?: BankRowView
}

export interface BankRunCounts {
  booked?: number
  already_booked?: number
  pending_skipped?: number
  to_review?: number
  deleted_before?: number
  errors?: number
}

const BASE = '/api/bank-sync'
const isBankSyncKey = (key: string) => key.startsWith(BASE)

/** Re-read every bank sync's status — after a link change made outside this page (the
 *  connector's Accounts list), whose "Sync" line appears only once an account is linked. */
export function refreshBankSyncs(): void {
  invalidateQueryCache(isBankSyncKey)
}

async function readJson<T>(path: string, fallback: string): Promise<T | null> {
  const r = await authFetch(path)
  if (r.status === 404) return null // the flag is off, or this connector has no data sync
  if (!r.ok) throw new Error(await detailOf(r, fallback))
  return (await r.json()) as T
}

/** Every bank connector that can sync without AI; [] while the flag is off. */
export function useBankSyncs(enabled: boolean) {
  return useQueryCache<BankSyncStatus[]>(
    BASE,
    async () => {
      if (!enabled) return []
      const body = await readJson<{ connectors: BankSyncStatus[] }>(
        BASE,
        t('automations.datasync.api.readSyncs'),
      )
      return body?.connectors ?? []
    },
    { enabled },
  )
}

/** One connector's sync; `data` is null when it has none (404). `poll` re-reads it every two
 *  seconds — only while a run is in progress, so an idle page costs nothing. */
export function useBankSync(provider: string, enabled = true, poll = false) {
  const key = `${BASE}/${provider}`
  return useQueryCache<BankSyncStatus | null>(
    key,
    async () =>
      enabled ? readJson<BankSyncStatus>(key, t('automations.datasync.api.readSync')) : null,
    { enabled, refetchInterval: poll ? 2000 : undefined },
  )
}

export function useBankSyncRuns(provider: string) {
  const key = `${BASE}/${provider}/runs`
  return useQueryCache<RunSummary[]>(key, async () => {
    const body = await readJson<{ runs: RunSummary[] }>(
      key,
      t('automations.datasync.api.readHistory'),
    )
    return body?.runs ?? []
  })
}

export function useBankReviews(provider: string | null, enabled = true) {
  const key = provider ? `${BASE}/reviews?provider=${provider}` : `${BASE}/reviews`
  return useQueryCache<BankReview[]>(
    key,
    async () => {
      if (!enabled) return []
      const body = await readJson<{ items: BankReview[] }>(
        key,
        t('automations.datasync.api.readReviews'),
      )
      return body?.items ?? []
    },
    { enabled },
  )
}

/** A bank-sync write. Resolves to the server's answer, or throws with what it said. */
export async function bankSyncSend<T = unknown>(
  path: string,
  method: 'PUT' | 'POST',
  body?: unknown,
): Promise<T> {
  const r = await authFetch(`${BASE}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  invalidateQueryCache(isBankSyncKey)
  if (!r.ok) throw new Error(await detailOf(r, t('automations.datasync.run.didntWorkLater')))
  return (await r.json()) as T
}

/** Where a bank's sync lives: its page in Automations → Data Sync. */
export const bankSyncSearch = (provider: string) => ({ view: 'sync', sync: `bank-${provider}` })
