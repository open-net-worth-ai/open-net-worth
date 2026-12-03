import type { PositionDisplay, ProposedChange } from '../../../../types/chat'
import { fBase, fDate } from '../../../../utils/format'
import {
  ApprovalFact,
  ApprovalFacts,
  ApprovalLead,
  ApprovalMeta,
  ApprovalNote,
} from '../ApprovalCard'
import { fBudgetMonth, fmt, permissionArguments, renderGenericValue } from '../cardTypes'
import { GenericChangePreview } from './GenericBodies'
import { useT, type TFunction } from '../../../../i18n'

// The envelope / group ids the planning tools stage, and the names the backend resolves beside
// them for the card (`_budget_confirm.with_names`). A card staged before names existed has ids only.
type Display = PositionDisplay & {
  envelope_id?: string
  from_envelope_id?: string
  to_envelope_id?: string
  envelope_name?: string
  from_envelope_name?: string
  to_envelope_name?: string
  group_name?: string
  category_name?: string
  category_names?: string[]
  needs_whole_amount?: boolean | null
}

// A name first; an older card's `category` next; the bare id (or `__rta`, the pool) last.
const envelopeLabel = (name: unknown, id: unknown, t: TFunction) =>
  id === '__rta' ? t('chat.approval.budget.readyToAssign') : fmt(name ?? id)

const amountOf = (d: Display) => (d.amount != null ? fBase(Number(d.amount)) : '—')

// The whole "Set … target on …" lead per target type (a type's word changes the sentence's
// grammar in other languages); an unknown type falls back to its id in the generic sentence.
const TARGET_LEADS: Record<string, string> = {
  by_date: 'chat.approval.budget.setTarget.byDate',
  monthly: 'chat.approval.budget.setTarget.monthly',
  weekly: 'chat.approval.budget.setTarget.weekly',
  yearly: 'chat.approval.budget.setTarget.yearly',
}

// A snooze is a budget month (YYYY-MM); anything else is a date.
const fSnoozeUntil = (v: string) =>
  /^\d{4}-\d{2}$/.test(v) ? fBudgetMonth(v) : fDate(v, 'short', 'always')

function TargetBody({ d }: { d: Display }) {
  const t = useT()
  const cat = envelopeLabel(d.envelope_name ?? d.category_name ?? d.category, d.envelope_id, t)
  if (!d.target_type) {
    return (
      <>
        <ApprovalLead>
          {t('chat.approval.budget.opOn', {
            op: fmt(d.op || t('chat.approval.budget.clearTarget')),
            category: cat,
          })}
        </ApprovalLead>
        <ApprovalMeta
          items={[
            d.snooze_until &&
              t('chat.approval.budget.until', { date: fSnoozeUntil(d.snooze_until) }),
          ]}
        />
      </>
    )
  }
  const leadKey = TARGET_LEADS[d.target_type]
  return (
    <>
      <ApprovalLead figure={amountOf(d)}>
        {leadKey
          ? t(leadKey, { category: cat })
          : t('chat.approval.budget.setTarget.other', { kind: d.target_type, category: cat })}
      </ApprovalLead>
      <ApprovalMeta
        items={[
          d.date && t('chat.approval.budget.by', { date: fDate(d.date, 'short', 'always') }),
          d.snooze_until &&
            t('chat.approval.budget.snoozedUntil', { date: fSnoozeUntil(d.snooze_until) }),
        ]}
      />
      {typeof d.needs_whole_amount === 'boolean' && (
        <ApprovalFacts>
          <ApprovalFact label={t('chat.approval.budget.progressCounts')}>
            {d.needs_whole_amount
              ? t('chat.approval.budget.setAside')
              : t('chat.approval.budget.balance')}
          </ApprovalFact>
        </ApprovalFacts>
      )}
    </>
  )
}

function GroupBody({ change, d }: { change: ProposedChange; d: Display }) {
  const t = useT()
  const group = fmt(d.group_name ?? d.group_id)
  if (change.type === 'group_create') {
    return <ApprovalLead>{fmt(d.name)}</ApprovalLead>
  }
  if (change.type === 'group_rename') {
    return (
      <ApprovalLead>
        {group}
        {d.name ? ` → ${d.name}` : ''}
      </ApprovalLead>
    )
  }
  if (change.type === 'group_reorder') {
    const order: string[] = d.order || []
    return (
      <>
        <ApprovalLead>
          {t('chat.approval.budget.reorderGroups', { count: order.length })}
        </ApprovalLead>
        <ApprovalMeta items={[order.join(' → ')]} />
      </>
    )
  }
  return (
    <>
      <ApprovalLead>{group}</ApprovalLead>
      <ApprovalNote>{t('chat.approval.budget.envelopesMoveToOthers')}</ApprovalNote>
    </>
  )
}

/** Shared body for all Planning / YNAB envelope budget ops, each on the approval-card
 * primitives (docs/APPROVAL_CARDS.md): a plain-words lead with the amount as its figure,
 * the month or the new order as the muted line. */
export function BudgetChangePreview({ change }: { change: ProposedChange }) {
  const t = useT()
  const d: Display = change.display || {}
  const month = fBudgetMonth(d.month)

  if (change.type === 'assign') {
    return (
      <>
        <ApprovalLead figure={amountOf(d)}>
          {t('chat.approval.budget.assignTo', {
            envelope: envelopeLabel(
              d.envelope_name ?? d.category_name ?? d.category,
              d.envelope_id,
              t,
            ),
          })}
        </ApprovalLead>
        <ApprovalMeta items={[month]} />
      </>
    )
  }

  if (change.type === 'move_money') {
    const from = envelopeLabel(d.from_envelope_name ?? d.from_category, d.from_envelope_id, t)
    const to = envelopeLabel(d.to_envelope_name ?? d.to_category, d.to_envelope_id, t)
    return (
      <>
        <ApprovalLead figure={amountOf(d)}>
          {t('chat.approval.budget.moveFrom', { from, to })}
        </ApprovalLead>
        <ApprovalMeta items={[month]} />
      </>
    )
  }

  if (change.type === 'set_target') return <TargetBody d={d} />

  if (change.type === 'move_category') {
    return (
      <ApprovalLead>
        {t('chat.approval.budget.moveInto', {
          envelope: envelopeLabel(
            d.envelope_name ?? d.category_name ?? d.category,
            d.envelope_id,
            t,
          ),
          group: fmt(d.group_name ?? d.group_id),
        })}
      </ApprovalLead>
    )
  }

  if (change.type === 'reorder_categories') {
    const cats: string[] = d.category_names ?? d.categories ?? []
    return (
      <>
        <ApprovalLead>
          {t('chat.approval.budget.reorderCategories', {
            count: cats.length,
            group: fmt(d.group_name ?? d.group_id),
          })}
        </ApprovalLead>
        <ApprovalMeta items={[cats.join(' → ')]} />
      </>
    )
  }

  if (change.type.startsWith('group_')) return <GroupBody change={change} d={d} />

  return <GenericChangePreview change={change} />
}

const sentenceCase = (key: string) => {
  const words = key.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The tool-permission body for apply_budget_operation / set_home_budget_engine, read off the
 * SAME `display.arguments` the generic card carries. The header already names the operation
 * and the method, so the body is only what the header can't say: the params, or the one
 * reassurance a lens switch needs. */
export function BudgetOperationChangePreview({ change }: { change: ProposedChange }) {
  const t = useT()
  if (change.grant_tool === 'set_home_budget_engine') {
    return <ApprovalNote>{t('chat.approval.budget.lensSwitchNote')}</ApprovalNote>
  }

  const args = permissionArguments(change)
  const params =
    args.params != null && typeof args.params === 'object' && !Array.isArray(args.params)
      ? (args.params as Record<string, unknown>)
      : {}
  const entries = Object.entries(params).filter(([, v]) => v != null && v !== '')
  if (entries.length === 0)
    return <ApprovalNote>{t('chat.approval.budget.noParameters')}</ApprovalNote>

  return (
    <ApprovalFacts>
      {entries.map(([k, v]) => (
        <ApprovalFact key={k} label={sentenceCase(k)}>
          {renderGenericValue(v)}
        </ApprovalFact>
      ))}
    </ApprovalFacts>
  )
}
