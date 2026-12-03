// How the stored facts are laid out: sections in a fixed order, topics inside them, and the facts
// the sort hasn't filed yet. Facts moved out of memory are kept 30 days but not shown.
import type { MemoryFact, MemoryTopicSummary } from '../../../hooks/useMemoryFacts'
import { t } from '../../../i18n'

export type MemorySectionInfo = {
  key: string
  readonly label: string
  flat?: boolean
  readonly note?: string
}

// `label` and `note` are read when shown, never frozen at module load, so they follow the language.
function section(key: string, labelKey: string, noteKey?: string, flat?: boolean) {
  return {
    key,
    ...(flat ? { flat } : {}),
    get label() {
      return t(labelKey)
    },
    get note() {
      return noteKey ? t(noteKey) : undefined
    },
  }
}

// The fixed sections, in display order. `flat` sections list their facts directly (no topics).
export const SECTIONS: readonly MemorySectionInfo[] = [
  section('you', 'settings.memory.section.you'),
  section('money', 'settings.memory.section.money'),
  section('plans', 'settings.memory.section.plans'),
  section(
    'open_items',
    'settings.memory.section.recent',
    'settings.memory.section.recent.note',
    true,
  ),
  section('other', 'settings.memory.section.other'),
]
// Facts saved before sections and topics existed, until the sort files them.
export const UNSORTED: MemorySectionInfo = section(
  'unsorted',
  'settings.memory.section.unsorted',
  'settings.memory.section.unsorted.note',
  true,
)

// A topic name is stored at most this long (the backend's `TOPIC_MAX_CHARS`).
const TOPIC_MAX_CHARS = 60

/** What two spellings of one topic have in common, as the backend's `topic_key`: whitespace
 *  collapsed, cut to 60 characters, trimmed, case folded. */
export function topicKey(name?: string | null): string {
  return (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ')
    .slice(0, TOPIC_MAX_CHARS)
    .trim()
    .toLowerCase()
}

/** A topic's generated summary line, matched by section and topic key (as the facts group), or
 *  '' when it has none yet. */
export function summaryOf(summaries: MemoryTopicSummary[], section: string, key: string): string {
  const hit = summaries.find((s) => s.section === section && topicKey(s.topic) === key)
  return hit?.summary.trim() ?? ''
}

/** The group key for facts filed with no topic. It has a leading space, which `topicKey` always
 *  trims, so no real topic name — not even "General" — can share it. */
export const NO_TOPIC_KEY = ' none'

export type Topic = {
  key: string
  name: string
  facts: MemoryFact[]
  updated: string
  named: boolean
}

export type Grouped = {
  bySection: Map<string, MemoryFact[]>
  unsorted: MemoryFact[]
}

function latest(facts: MemoryFact[]): string {
  return facts.reduce((m, f) => ((f.updated_at ?? '') > m ? (f.updated_at ?? '') : m), '')
}

/** As the backend's `is_expired`: once filed, only an Open item expires on its date; a legacy
 *  fact not yet filed only when it was `time_bound` (a `durable` one's stray date never meant one). */
function isExpired(f: MemoryFact, today: string): boolean {
  if (!f.expires_at || f.expires_at.slice(0, 10) >= today) return false
  if (f.state === 'live' || f.section) return f.section === 'open_items'
  return (f.tier ?? 'time_bound') === 'time_bound'
}

const localDay = (d = new Date()) => d.toLocaleDateString('en-CA')

export function groupFacts(facts: MemoryFact[], today = localDay()) {
  const known = new Set(SECTIONS.map((s) => s.key))
  const out: Grouped = { bySection: new Map(), unsorted: [] }
  for (const f of facts) {
    if (f.state === 'retired' || isExpired(f, today)) continue
    else if (f.section && known.has(f.section))
      out.bySection.set(f.section, [...(out.bySection.get(f.section) ?? []), f])
    else out.unsorted.push(f)
  }
  return out
}

export function topicsOf(facts: MemoryFact[]): Topic[] {
  const byKey = new Map<string, { name: string; facts: MemoryFact[] }>()
  for (const f of facts) {
    const key = topicKey(f.topic) || NO_TOPIC_KEY
    const group = byKey.get(key) ?? {
      name: (f.topic ?? '').trim() || t('settings.memory.generalTopic'),
      facts: [],
    }
    group.facts.push(f)
    byKey.set(key, group)
  }
  return [...byKey.entries()]
    .map(([key, g]) => ({
      key,
      name: g.name,
      facts: g.facts,
      updated: latest(g.facts),
      named: g.facts.some((f) => topicKey(f.topic) !== ''),
    }))
    .sort((a, b) => (a.updated < b.updated ? 1 : -1))
}

/** Case-insensitive: a fact matches by its text or its topic's name. */
export function matchesFilter(f: MemoryFact, needle: string): boolean {
  return (f.content + ' ' + (f.topic ?? '')).toLowerCase().includes(needle)
}
