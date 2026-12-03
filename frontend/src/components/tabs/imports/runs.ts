import { useState } from 'react'
import { authFetch } from '../../../api/client'
import { t } from '../../../i18n'
import { invalidateQueryCache, useQueryCache } from '../../../state/queryCache'
import { fDateTime } from '../../../utils/format'
import type { BadgeTone } from '../../ui'
import type { Version } from './sync'

// Import runs: every Import / Verify / Preview of a provider's importer is a record on the
// server (GET /api/imports/runs), so a reload, another device or a restart finds it again. The
// list carries summaries; a run opened as a report carries the whole record.

export type RunKind = 'import' | 'verify' | 'preview' | 'sync'
export type RunStatus = 'running' | 'done' | 'failed' | 'interrupted'

export interface ImportAccountLine {
  name: string
  mask: string
  state: 'waiting' | 'reading' | 'done' | 'failed' | 'skipped'
  rows: number | null
}

export interface RunSummary {
  id: string
  provider: string
  kind: RunKind
  trigger: 'manual' | 'scheduled'
  status: RunStatus
  started_at: string
  finished_at: string | null
  plan_id: string
  plan_name: string
  outcome: string
  archived_at: string | null
  phase: string
  // A bank sync also names what it is on: the account being read (`label`).
  progress: {
    done: number
    total: number
    label?: string
    /** A bank sync's accounts, one line each, while it reads them. */
    accounts?: ImportAccountLine[]
  }
  error: string | null
}

export interface Counts {
  created: number
  existing: number
  refused: number
  failed: number
}
export interface Problem {
  item: string
  reason: string
  hint: string
}
export interface Check {
  check: string
  unit: 'money' | 'count' | 'text'
  ynab_value: number | string
  onw_value: number | string
  difference: number | null
  note: string
}
export interface Verification {
  ok: boolean
  checks_total: number
  checks_matching: number
  mismatches: Check[]
  matches: Check[]
}
export interface MatchPair {
  /** The YNAB transaction's id: the key of a "same as" answer. */
  ref: string
  date: string
  payee: string | null
  amount: number
  existing: { id: string; date: string; payee: string | null; amount: number }
}
/** What importing into a linked account does with its rows. */
export interface LinkMatch {
  matched: number
  to_check: number
  added: number
  /** The account's own rows YNAB does not hold. */
  own_only: number
  pairs: MatchPair[]
}
export interface PreviewAccount {
  /** The YNAB account id. Absent on a preview recorded before accounts could be linked. */
  id?: string
  name: string
  ynab_type: string
  type: string
  on_budget?: boolean
  closed: boolean
  opening_balance: number
  transactions: number
  /** The account here it goes into: chosen in this review, or linked by an earlier import. */
  link?: { id: string; name: string } | null
  chosen?: boolean
  candidates?: { id: string; name: string; type: string }[]
  match?: LinkMatch | null
  /** The types the server allows for it, for an app that doesn't say. */
  type_options?: string[]
}
/** Where a YNAB category goes in this book, as the server decided it for the review. */
export interface PreviewCategory {
  id: string
  label: string
  name: string
  hidden: boolean
  /** One of the book's categories (cat:…), an envelope to add it to (env:…), or none: a new one. */
  link: { ref: string; name: string; kind: 'linked' | 'category' | 'envelope' } | null
  chosen: boolean
  /** One of the book's categories suggested only because its name is close, not the same. */
  close?: boolean
  /** An envelope of the same name that holds other categories: offered, never chosen for them. */
  offer?: string | null
  /** Matches more than one of the book's categories: the person has to pick. */
  ask: boolean
  options: { ref: string; name: string }[]
  /** YNAB has money assigned to it, so one of yours with no envelope gets one. */
  assigned?: boolean
  /** Picked from several of yours that read the same, as the one spelled most like it. */
  among?: boolean
  /** The name a new category (and its new envelope) would get. */
  new_name?: string
  /** An income category: it gets no envelope here, and what comes in raises Ready to Assign. */
  income?: boolean
  /** One line on what its budget does. */
  note: string
}
export interface PreviewGroup {
  /** The YNAB category group's id. */
  id: string
  name: string
  /** The group here it matches, if any. */
  group: { id: string; name: string } | null
  categories: PreviewCategory[]
}
/** One of the book's envelopes as a category of yours sits in it. */
export interface ChoiceEnvelope {
  name: string
  color: string
  /** It holds other categories too, so its Assigned won't sync. */
  shared: boolean
}
export interface CategoryChoices {
  categories: {
    ref: string
    name: string
    color?: string
    envelope?: ChoiceEnvelope | null
    /** In no envelope: what one made for it would be called. */
    new_envelope?: string | null
  }[]
  envelopes: { ref: string; name: string; color?: string; holds: number }[]
}
export interface PreviewTxn {
  date: string
  kind: 'expense' | 'income' | 'transfer'
  account: string | null
  to_account: string | null
  payee: string | null
  category: string | null
  amount: number
  memo: string | null
}
export interface Preview {
  plan_name: string
  currency: string
  accounts: PreviewAccount[]
  categories: number
  groups: number
  transactions: number
  splits: number
  transfers: number
  budget_months: number
  warnings: string[]
  book_state: 'fresh' | 'rerun' | 'foreign'
  base_currency: string
  currency_change: boolean
  currency_blocked: boolean
  prune: { categories: string[]; groups: string[] }
  /** The import keeps the unused starter categories (absent on an older preview). */
  keep_starters?: boolean
  money_data: string[]
  /** Absent on a preview recorded before the review listed them. */
  category_groups?: PreviewGroup[]
  category_choices?: CategoryChoices
  transaction_list?: PreviewTxn[]
  /** The budget states no currency, so the review asks. */
  currency_asked?: boolean
  budget_mode?: 'envelope' | 'tracking' | null
}
export interface FieldChange {
  name: string
  before: string
  after: string
}
export interface TxnChange {
  direction: 'sent' | 'pulled'
  txn_id: string | null
  date: string | null
  payee: string | null
  account: string | null
  amount: number | null
  currency: string
  action: 'created' | 'updated' | 'deleted'
  fields: FieldChange[]
}
export interface AssignedChange {
  direction: 'sent' | 'pulled'
  category: string
  month: string
  before: number
  after: number
}
export interface CategoryChange {
  direction: 'sent' | 'pulled'
  text: string
}
export interface SyncConflict {
  id: string
  description: string
  reason: string
  onw_value: Version | null
  ynab_value: Version | null
  status: 'open'
}
export interface Note {
  item: string
  reason: string
}
export interface SyncTotals {
  sent: number
  pulled: number
  assigned: number
  categories: number
  conflicts: number
  deferred: number
  errors: number
}
export interface RunRecord extends RunSummary {
  // a sync run's itemized record (kind === 'sync')
  requests_used?: number
  totals?: SyncTotals
  txn_changes?: TxnChange[]
  assigned_changes?: AssignedChange[]
  category_changes?: CategoryChange[]
  notes?: Note[]
  conflicts?: SyncConflict[]
  deferred?: Note[]
  errors?: Note[]
  not_stored?: Record<string, number>
  log: { at: string; line: string }[]
  counts: Record<string, Counts>
  problems: Problem[]
  warnings: Problem[]
  book_state: Preview['book_state'] | null
  backup_name: string | null
  preview: Preview | null
  verification: Verification | null
}

// Read when a screen renders, never at module load, so each read is in the current language.
export const KIND_LABEL: Record<RunKind, string> = {
  get import() {
    return t('imports.runs.kind.import')
  },
  get verify() {
    return t('imports.runs.kind.verify')
  },
  get preview() {
    return t('imports.runs.kind.preview')
  },
  get sync() {
    return t('imports.runs.kind.sync')
  },
}
export const STATUS_LABEL: Record<RunStatus, string> = {
  get running() {
    return t('imports.runs.status.running')
  },
  get done() {
    return t('imports.runs.status.done')
  },
  get failed() {
    return t('imports.runs.status.failed')
  },
  get interrupted() {
    return t('imports.runs.status.interrupted')
  },
}
export const STATUS_TONE: Record<RunStatus, BadgeTone> = {
  running: 'neutral',
  done: 'pos',
  failed: 'neg',
  interrupted: 'warn',
}

const POLL_MS = 2000

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`

export function messageOf(body: { detail?: unknown } | null, fallback: string): string {
  const detail = body?.detail as string | { message?: string } | undefined
  if (typeof detail === 'string') return detail
  return detail?.message || fallback
}

export async function detailOf(r: Response, fallback: string): Promise<string> {
  return messageOf(await r.json().catch(() => null), fallback)
}

export function useRuns(provider: string, includeArchived: boolean, enabled = true) {
  const [polling, setPolling] = useState(false)
  const runs = useQueryCache<RunSummary[]>(
    `/api/imports/runs?provider=${provider}&archived=${includeArchived}`,
    async () => {
      // Every write revalidates every subscriber, so this is what keeps an app that's off quiet.
      if (!enabled) return undefined as unknown as RunSummary[]
      const r = await authFetch(
        `/api/imports/runs?provider=${provider}&archived=${includeArchived}`,
      )
      if (!r.ok) throw new Error(await detailOf(r, t('imports.runs.loadHistoryFailed')))
      return ((await r.json()) as { runs: RunSummary[] }).runs
    },
    { enabled, refetchInterval: enabled && polling ? POLL_MS : undefined },
  )
  const running = !!runs.data?.some((r) => r.status === 'running')
  if (running !== polling) setPolling(running)
  return runs
}

export function useRun(id: string | undefined) {
  const [polling, setPolling] = useState(false)
  const run = useQueryCache<RunRecord | null>(
    `/api/imports/runs/${id ?? ''}`,
    async () => {
      if (!id) return null
      const r = await authFetch(`/api/imports/runs/${id}`)
      if (!r.ok) throw new Error(await detailOf(r, t('imports.runs.loadRunFailed')))
      return (await r.json()) as RunRecord
    },
    { enabled: !!id, refetchInterval: polling ? POLL_MS : undefined },
  )
  const running = run.data?.status === 'running'
  if (running !== polling) setPolling(running)
  return run
}

export async function setArchived(id: string, archived: boolean): Promise<string | null> {
  try {
    const r = await authFetch(`/api/imports/runs/${id}/${archived ? 'archive' : 'unarchive'}`, {
      method: 'POST',
    })
    if (!r.ok) return await detailOf(r, t('imports.runs.updateFailed'))
    invalidateQueryCache('/api/imports/runs')
    return null
  } catch {
    return t('imports.common.unreachable')
  }
}

export function formatWhen(iso: string | null): string {
  if (!iso) return '—'
  return fDateTime(iso, 'short', 'always')
}

export function formatDuration(run: Pick<RunSummary, 'started_at' | 'finished_at'>): string {
  if (!run.finished_at) return '—'
  const seconds = Math.max(
    0,
    Math.round((Date.parse(run.finished_at) - Date.parse(run.started_at)) / 1000),
  )
  if (seconds < 60) return t('imports.runs.seconds', { s: seconds })
  return t('imports.runs.minutes', { m: Math.floor(seconds / 60), s: seconds % 60 })
}

export function runTitle(run: Pick<RunSummary, 'kind' | 'plan_name' | 'plan_id'>): string {
  return `${KIND_LABEL[run.kind]} · ${run.plan_name || run.plan_id}`
}
