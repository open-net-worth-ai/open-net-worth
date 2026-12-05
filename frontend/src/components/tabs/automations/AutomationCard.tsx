import { Clock3, Zap } from 'lucide-react'
import type { Automation } from '../../../api/automations'
import { AutomationMenu } from './AutomationMenu'
import {
  automationCustomRule,
  automationTriggerLabel,
  type AutomationOptions,
} from './AutomationTriggerSummary'
import { useT } from '../../../i18n'
import { automationDescription, automationName } from './automationDisplay'

export function AutomationCard({
  automation,
  options,
  busy,
  onOpen,
  onRunNow,
  onToggle,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  automation: Automation
  options?: AutomationOptions
  busy?: boolean
  onOpen: () => void
  onRunNow: () => void
  onToggle: () => void
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const t = useT()
  const paused = automation.status === 'paused'
  const finished = automation.status === 'completed'
  const name = automationName(automation, t)
  const description =
    automationDescription(automation, t).trim() ||
    firstSentence(automation.instructions) ||
    t('automations.card.noDescription')
  const mailStarter = paused && automation.provenance.system_key === 'mail_ledger'
  const TriggerIcon = automation.trigger.kind === 'event' ? Zap : Clock3
  // Lucius entity wiring: `automation` is a registered mention type, but this card never
  // emitted the attributes, so an automation could be @-mentioned and nothing else — not
  // dragged into the dock, not right-clicked "Ask Lucius". DragRightClick binds globally on
  // [data-entity-id][draggable], so the attributes below ARE the wiring.
  return (
    <article
      className={`a3-row${paused || finished ? ' off' : ''}`}
      aria-label={name}
      data-od-id={`automation-row-${automation.id}`}
      data-entity-id={`automation:${automation.id}`}
      data-entity-label={name}
      draggable
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen()
      }}
    >
      <span className="a3-row-body">
        <span className="a3-row-title">
          <span className="t">{name}</span>
          {paused && <span className="a3-tag warn">{t('automations.card.paused')}</span>}
          {finished && <span className="a3-tag">{t('automations.card.finished')}</span>}
        </span>
        <span className="a3-row-blurb">
          {mailStarter ? t('automations.card.mailStarter') : description}
        </span>
        <span
          className={`a3-when${paused || finished ? ' off' : ''}${automation.trigger.kind === 'event' ? ' evt' : ''}`}
          title={automationCustomRule(automation.trigger) ?? undefined}
        >
          <TriggerIcon size={13} strokeWidth={1.7} aria-hidden="true" />
          {automationTriggerLabel(automation.trigger, options)}
        </span>
      </span>
      <span className="a3-row-right" onClick={(event) => event.stopPropagation()}>
        <AutomationMenu
          items={[
            { label: t('automations.card.runNow'), disabled: busy, onSelect: onRunNow },
            ...(finished
              ? []
              : [
                  {
                    label: paused ? t('automations.card.resume') : t('automations.card.pause'),
                    disabled: busy,
                    onSelect: onToggle,
                  },
                ]),
            {
              label: finished ? t('automations.card.editToRunAgain') : t('automations.card.edit'),
              onSelect: onEdit,
            },
            { label: t('automations.card.duplicate'), onSelect: onDuplicate },
            { label: t('automations.card.delete'), danger: true, onSelect: onDelete },
          ]}
        />
      </span>
    </article>
  )
}

function firstSentence(value: string) {
  return (value.trim().split(/(?<=[.!?])\s|\n/)[0] ?? '').trim()
}
