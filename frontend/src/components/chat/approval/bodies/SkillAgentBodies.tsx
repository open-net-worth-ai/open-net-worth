import { useMemo, useState } from 'react'
import { diffLines } from 'diff'
import type { ProposedChange, TextEditDisplay } from '../../../../types/chat'
import {
  ApprovalDetails,
  ApprovalDiff,
  ApprovalDiffLine,
  ApprovalFact,
  ApprovalFacts,
  ApprovalMeta,
  ApprovalSection,
  ApprovalToggle,
} from '../ApprovalCard'
import { fmt } from '../cardTypes'
import { useT, type TFunction } from '../../../../i18n'

type Display = NonNullable<ProposedChange['display']>

const fieldName = (field: string) => field.replace(/_/g, ' ')
// A prompt with and without a final newline would otherwise show its last line as changed.
const endLine = (text: string) => (text.endsWith('\n') ? text : `${text}\n`)
const toolsText = (tools: string[], t: TFunction) =>
  tools.length > 0 ? tools.join(', ') : t('chat.approval.agent.toolsNone')
const clip = (text: string, max = 60) => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

// The auto-apply grant (P3-AG4) means the agent may APPLY, not just propose — so it is a
// full-weight fact, never folded away. Absent/empty ⇒ propose-only.
function AutoApplyGrant({ grant }: { grant: Display['auto_apply'] }) {
  const t = useT()
  if (!grant || grant.capabilities.length === 0) {
    return (
      <ApprovalFact label={t('chat.approval.agent.autoApply')} tone="muted">
        {t('chat.approval.agent.proposeOnly')}
      </ApprovalFact>
    )
  }
  const unattended = grant.unattended_capabilities ?? []
  return (
    <>
      <ApprovalFact
        label={t('chat.approval.agent.autoApply')}
        tone="bad"
        title={t('chat.approval.agent.autoApplyTitle')}
      >
        {t('chat.approval.agent.mayApply', { capabilities: grant.capabilities.join(', ') })}
      </ApprovalFact>
      {unattended.length > 0 && (
        <ApprovalFact
          label={t('chat.approval.agent.unattended')}
          tone="warn"
          title={t('chat.approval.agent.unattendedTitle')}
        >
          {unattended.join(', ')}
        </ApprovalFact>
      )}
      {grant.max_writes_per_run != null && (
        <ApprovalFact label={t('chat.approval.agent.maxWrites')}>
          {grant.max_writes_per_run}
        </ApprovalFact>
      )}
      {grant.max_amount_base != null && (
        <ApprovalFact label={t('chat.approval.agent.maxAmount')}>
          {fmt(grant.max_amount_base)}
        </ApprovalFact>
      )}
    </>
  )
}

/** An exact {old,new} text edit (RFC 2026-07-20 §14.2): the model supplied the delta, so it
 * renders as asked — nothing derived, no part of the surrounding body collapsed. */
export function TextEditCell({ edit }: { edit: TextEditDisplay }) {
  return (
    <ApprovalDiff>
      <ApprovalDiffLine kind="removed">
        {edit.old}
        {edit.old_truncated ? ' …' : ''}
      </ApprovalDiffLine>
      <ApprovalDiffLine kind="added">
        {edit.new}
        {edit.new_truncated ? ' …' : ''}
      </ApprovalDiffLine>
    </ApprovalDiff>
  )
}

function PromptText({ preview, full }: { preview?: string; full?: string }) {
  const t = useT()
  const text = full || preview || ''
  if (!text) return null
  return (
    <ApprovalDetails summary={t('chat.approval.agent.promptSummary', { text: clip(text) })}>
      <ApprovalDiff>
        {text.split('\n').map((line, i) => (
          <ApprovalDiffLine key={i} kind="added">
            {line}
          </ApprovalDiffLine>
        ))}
      </ApprovalDiff>
    </ApprovalDetails>
  )
}

function PromptDiffCell({
  oldFull,
  newPreview,
  newFull,
}: {
  oldFull?: string
  newPreview?: string
  newFull?: string
}) {
  const t = useT()
  const [expanded, setExpanded] = useState(false)
  const hasDiff = oldFull != null && newFull != null
  const rows = useMemo(() => {
    if (!hasDiff) return []
    return diffLines(endLine(oldFull), endLine(newFull)).flatMap((hunk, i) => {
      const kind = hunk.added ? 'added' : hunk.removed ? 'removed' : 'context'
      const lines = hunk.value.split('\n')
      if (lines[lines.length - 1] === '') lines.pop()
      return lines.map((text, j) => ({ key: `${i}-${j}`, kind, text }) as const)
    })
  }, [hasDiff, oldFull, newFull])

  if (!hasDiff) return <PromptText preview={newPreview} full={newFull} />
  const count = (kind: 'added' | 'removed') => rows.filter((r) => r.kind === kind).length
  return (
    <ApprovalSection title={t('chat.approval.agent.promptRewritten')}>
      <ApprovalToggle onClick={() => setExpanded((e) => !e)}>
        {expanded
          ? t('chat.approval.agent.hideDiff')
          : t('chat.approval.agent.showDiff', {
              added: count('added'),
              removed: count('removed'),
            })}
      </ApprovalToggle>
      {expanded && (
        <ApprovalDiff>
          {rows.map((r) => (
            <ApprovalDiffLine key={r.key} kind={r.kind}>
              {r.text}
            </ApprovalDiffLine>
          ))}
        </ApprovalDiff>
      )}
    </ApprovalSection>
  )
}

export function AgentCreatePreview({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = change.display || {}
  const prompt = change.agent?.prompt
  return (
    <>
      <ApprovalMeta items={[d.description]} />
      <ApprovalFacts>
        <ApprovalFact label={t('chat.approval.agent.tools')}>
          {toolsText(d.allowed_tools || [], t)}
        </ApprovalFact>
        {d.model && <ApprovalFact label={t('chat.approval.agent.model')}>{d.model}</ApprovalFact>}
        {d.channels && d.channels.length > 0 && (
          <ApprovalFact label={t('chat.approval.agent.channels')}>
            {d.channels.join(', ')}
          </ApprovalFact>
        )}
        <AutoApplyGrant grant={d.auto_apply} />
      </ApprovalFacts>
      <PromptText
        preview={d.prompt_preview}
        full={typeof prompt === 'string' ? prompt : undefined}
      />
    </>
  )
}

// Renders only the fields present in the change's display — the backend includes a field's
// new value only when it is being changed.
const AGENT_FIELDS_SHOWN = [
  'description',
  'prompt',
  'allowed_tools',
  'model',
  'channels',
  'enabled',
  'auto_apply',
]

function AgentUpdateFacts({ d, fields }: { d: Display; fields: string[] }) {
  const t = useT()
  const empty = (v: unknown) => (v == null || v === '' ? '—' : String(v))
  return (
    <ApprovalFacts>
      {d.description != null && (
        <ApprovalFact label={t('chat.approval.agent.description')}>
          {empty(d.description)}
        </ApprovalFact>
      )}
      {d.allowed_tools != null && (
        <ApprovalFact label={t('chat.approval.agent.tools')}>
          {toolsText(d.allowed_tools, t)}
        </ApprovalFact>
      )}
      {d.model !== undefined && (
        <ApprovalFact label={t('chat.approval.agent.model')}>{empty(d.model)}</ApprovalFact>
      )}
      {d.channels !== undefined && (
        <ApprovalFact label={t('chat.approval.agent.channels')}>
          {empty(d.channels?.join(', '))}
        </ApprovalFact>
      )}
      {d.enabled !== undefined && (
        <ApprovalFact label={t('chat.approval.agent.enabled')}>
          {d.enabled ? t('chat.approval.yes') : t('chat.approval.no')}
        </ApprovalFact>
      )}
      {fields.includes('auto_apply') && <AutoApplyGrant grant={d.auto_apply} />}
    </ApprovalFacts>
  )
}

export function AgentUpdatePreview({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = change.display || {}
  const fields = d.changed_fields || []
  const others = fields.filter((f) => !AGENT_FIELDS_SHOWN.includes(f)).map(fieldName)
  const newFullPrompt = change.changes?.prompt
  return (
    <>
      <ApprovalMeta
        items={[
          others.length > 0 && t('chat.approval.agent.alsoChanges', { fields: others.join(', ') }),
        ]}
      />
      <AgentUpdateFacts d={d} fields={fields} />
      {d.prompt_edit ? (
        <ApprovalSection title={t('chat.approval.agent.promptEdit')}>
          <TextEditCell edit={d.prompt_edit} />
        </ApprovalSection>
      ) : d.prompt_preview != null ? (
        <PromptDiffCell
          oldFull={d.prompt_old}
          newPreview={d.prompt_preview}
          newFull={typeof newFullPrompt === 'string' ? newFullPrompt : undefined}
        />
      ) : null}
    </>
  )
}

export function SkillUpdateBody({ change }: { change: ProposedChange }) {
  const t = useT()
  const d = change.display || {}
  const fields = d.changed_fields || []
  return (
    <>
      {fields.length > 0 && (
        <ApprovalFacts>
          <ApprovalFact label={t('chat.approval.skill.changes')}>
            {fields.map(fieldName).join(', ')}
          </ApprovalFact>
        </ApprovalFacts>
      )}
      {d.body_edit && (
        <ApprovalSection title={t('chat.approval.skill.bodyEdit')}>
          <TextEditCell edit={d.body_edit} />
        </ApprovalSection>
      )}
    </>
  )
}
