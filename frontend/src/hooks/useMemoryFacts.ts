import { authFetch } from '../api/client'
import { useCachedFetchState } from '../state/queryCache'
import { t, type MessageKey } from '../i18n'

export interface MemoryFact {
  id: string
  content: string
  source?: string
  tier?: string
  /** `live` (filed), `unsorted` (waiting for the sort) or `retired` (moved out, kept 30 days).
   *  Section key (you, money, plans, open_items, other) and topic name — the memory redesign,
   *  ADR 2026-10-25-memory-keeps-only-what-has-no-other-home amendment 4. Absent on legacy facts. */
  state?: string
  section?: string | null
  topic?: string | null
  retired_reason?: string | null
  retired_at?: string | null
  expires_at?: string | null
  last_used_at?: string | null
  updated_at?: string
  created_at?: string
}

/** A topic's generated one-line summary — display-only, written by the idle sweep (ADR
 *  2026-10-25-memory-keeps-only-what-has-no-other-home amendment 8). */
export interface MemoryTopicSummary {
  section: string
  topic: string
  summary: string
  updated_at: string
}

export interface MemorySettings {
  enabled: boolean
  search_chats: boolean
  sensitive_topics: boolean
}

export const MEMORY_FACTS_KEY = '/api/memory/facts'
export const MEMORY_SETTINGS_KEY = '/api/memory/settings'

export async function getMemorySettings(): Promise<MemorySettings> {
  const r = await authFetch(MEMORY_SETTINGS_KEY)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<MemorySettings>
}

const REJECTED_REASONS: Record<string, MessageKey> = {
  empty: 'misc.memory.rejected.empty',
  too_long: 'misc.memory.rejected.tooLong',
  bad_section: 'misc.memory.rejected.badSection',
  bad_expiry: 'misc.memory.rejected.badExpiry',
  ledger_figure: 'misc.memory.rejected.ledgerFigure',
  identifier: 'misc.memory.rejected.identifier',
  sensitive_off: 'misc.memory.rejected.sensitiveOff',
  unknown_id: 'misc.memory.rejected.unknownId',
}

/** A sentence for the first thing the server refused in a write, or '' when nothing was. */
export function rejectedNote(body: { rejected?: { reason?: string }[] }): string {
  const first = body.rejected?.[0]
  if (!first) return ''
  const key = REJECTED_REASONS[first.reason ?? '']
  return t(key ?? 'misc.memory.rejected.other')
}

interface FactsResponse {
  facts: MemoryFact[]
  total: number
  topics?: MemoryTopicSummary[]
}

async function getFacts(): Promise<FactsResponse> {
  const r = await authFetch(MEMORY_FACTS_KEY)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<FactsResponse>
}

/** The stored-memory list and its edits and deletes, used by the one memory browser
 *  (components/tabs/settings/MemoryBrowser). `notify` gets one short line per outcome. */
export function useMemoryFacts(notify: (message: string) => void) {
  const { data, refresh, initialLoading } = useCachedFetchState(MEMORY_FACTS_KEY, getFacts, {
    staleTime: 0,
  })

  async function remove(path: string, done: string) {
    try {
      const r = await authFetch(path, { method: 'DELETE' })
      if (!r.ok) {
        notify(t('misc.memory.forgetFailed', { status: r.status }))
        return
      }
      void refresh()
      notify(done)
    } catch {
      notify(t('misc.memory.unreachable'))
    }
  }

  /** Rewrite one fact's text as typed. True when saved. */
  async function edit(id: string, content: string): Promise<boolean> {
    try {
      const r = await authFetch(`${MEMORY_FACTS_KEY}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      })
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { detail?: unknown }
        notify(
          typeof body.detail === 'string'
            ? body.detail
            : t('misc.memory.saveFailed', { status: r.status }),
        )
        return false
      }
      void refresh()
      notify(t('misc.memory.saved'))
      return true
    } catch {
      notify(t('misc.memory.unreachable'))
      return false
    }
  }

  /** Forget every fact filed under one topic. */
  function deleteTopic(section: string, topic: string) {
    const query = new URLSearchParams({ section, topic }).toString()
    return remove(`/api/memory/topics?${query}`, t('misc.memory.forgotten'))
  }

  /** "Tell Lucius what to change" — one sentence that adds, rewrites or forgets facts, scoped to
   *  the section (and topic, when it has a name) the user opened. What changed and Lucius's own
   *  sentence on it when the server applied it; null when it was refused or failed. */
  async function instruct(
    instruction: string,
    scope?: InstructScope,
  ): Promise<InstructOutcome | null> {
    const body = scope
      ? { instruction, section: scope.section, ...(scope.topic ? { topic: scope.topic } : {}) }
      : { instruction }
    try {
      const r = await authFetch('/api/memory/instruct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const out = (await r.json().catch(() => ({}))) as Partial<InstructResult> & {
        detail?: string
      }
      if (!r.ok) {
        notify(
          typeof out.detail === 'string'
            ? out.detail
            : t('misc.memory.updateFailed', { status: r.status }),
        )
        return null
      }
      void refresh()
      // Shown by the box itself — what changed, why, and what was refused — not as a toast.
      return {
        changes: Array.isArray(out.changes) ? out.changes : [],
        reply: typeof out.reply === 'string' ? out.reply : '',
        refused: rejectedNote(out),
      }
    } catch {
      notify(t('misc.memory.unreachable'))
      return null
    }
  }

  return {
    edit,
    instruct,
    deleteTopic,
    facts: data?.facts ?? [],
    summaries: data?.topics ?? [],
    loading: initialLoading,
    forget: (id: string) =>
      remove(`${MEMORY_FACTS_KEY}/${encodeURIComponent(id)}`, t('misc.memory.forgotten')),
    forgetAll: () => remove(MEMORY_FACTS_KEY, t('misc.memory.allForgotten')),
  }
}

/** Where the "Tell Lucius" box was opened: a section, and the topic's name when it has one. */
export interface InstructScope {
  section: string
  topic?: string
}

export interface InstructChange {
  change: 'added' | 'updated' | 'removed'
  where: string
  text: string
  was?: string | null
}

export interface InstructOutcome {
  changes: InstructChange[]
  /** Lucius's own sentence: what it changed, or why nothing needed changing. */
  reply: string
  /** What the write path refused, and why ("" when nothing was). */
  refused: string
}

interface InstructResult {
  added: number
  updated: number
  removed: number
  rejected: { reason?: string }[]
  changes: InstructChange[]
  reply: string
}
