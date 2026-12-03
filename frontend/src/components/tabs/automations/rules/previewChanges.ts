import type { RuleMatch } from '../../../../api/automations'
import { t as translate, type TFunction } from '../../../../i18n'

interface Labels {
  categories: Array<{ id: string; label: string }>
}

const name = (labels: Labels, id: string | null, t: TFunction) =>
  id
    ? (labels.categories.find((c) => c.id === id)?.label ?? id)
    : t('automations.rules.change.uncategorized')

/** What changes on one row, as short "field: before → after" phrases. */
export function describeChanges(
  match: RuleMatch,
  labels: Labels,
  t: TFunction = translate,
): string[] {
  const after = match.after
  if (!after) return []
  const out: string[] = []
  // A split row's category is the ledger's "split" marker — "Split into N lines" says it.
  if (after.category !== match.category && after.category !== 'split') {
    out.push(
      t('automations.rules.change.category', {
        before: name(labels, match.category, t),
        after: name(labels, after.category, t),
      }),
    )
  }
  // The server sends null for a row with no tags or no split lines.
  const before = match.tags ?? []
  const added = (after.tags ?? []).filter((tag) => !before.includes(tag))
  if (added.length) out.push(t('automations.rules.change.tags', { tags: added.join(', ') }))
  if (after.payee_id !== match.payee_id) {
    out.push(
      t('automations.rules.change.payee', {
        before: match.payee_name ?? t('automations.rules.change.payeeNone'),
      }),
    )
  }
  if (after.description !== match.description) {
    out.push(t('automations.rules.change.description', { text: String(after.description) }))
  }
  if (after.memo !== match.memo) {
    out.push(t('automations.rules.change.memo', { text: String(after.memo) }))
  }
  const lines = after.splits?.length ?? 0
  if (lines !== (match.splits?.length ?? 0) && lines > 0) {
    out.push(t('automations.rules.change.split', { count: lines }))
  }
  return out
}
