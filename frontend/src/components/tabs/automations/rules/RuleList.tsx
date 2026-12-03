// The Rules, in the order they run. A row reorders by dragging its handle, or from the keyboard:
// focus the handle and press the up or down arrow (Move up / Move down in the menu does the same).
import { useState } from 'react'
import { GripVertical } from 'lucide-react'
import type { Automation } from '../../../../api/automations'
import { Badge, Switch } from '../../../ui'
import { timeAgo } from '../../../../utils/format'
import { useT, type TFunction } from '../../../../i18n'
import { AutomationMenu } from '../AutomationMenu'

function matchSummary(rule: Automation, t: TFunction): string {
  const count = Number(rule.stats.match_count ?? 0)
  const last = typeof rule.stats.last_matched_at === 'string' ? rule.stats.last_matched_at : null
  if (count === 0) return t('automations.rules.list.notMatched')
  const when = last ? timeAgo(last) : ''
  const n = count.toLocaleString()
  return when
    ? t('automations.rules.list.matchCountLast', { count, n, when })
    : t('automations.rules.list.matchCount', { count, n })
}

export function RuleList({
  rules,
  reorderable,
  busyId,
  onMove,
  onToggle,
  onEdit,
  onDelete,
}: {
  rules: Automation[]
  /** False while a filter is on: a partial list cannot be reordered. */
  reorderable: boolean
  busyId: string | null
  /** Moves the Rule with this id to `index` of the FULL order. */
  onMove: (id: string, toIndex: number) => void
  onToggle: (rule: Automation) => void
  onEdit: (rule: Automation) => void
  onDelete: (rule: Automation) => void
}) {
  const t = useT()
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const finishDrag = () => {
    setDragId(null)
    setOverId(null)
  }
  return (
    <ol className="rl-list" aria-label={t('automations.rules.list.aria')}>
      {rules.map((rule, index) => {
        const paused = rule.status === 'paused'
        const stop = rule.execution.stop === true
        return (
          <li
            key={rule.id}
            className={`rl-item${paused ? ' off' : ''}${dragId === rule.id ? ' dragging' : ''}${overId === rule.id && dragId !== rule.id ? ' over' : ''}`}
            data-od-id={`rule-row-${rule.id}`}
            onDragOver={(event) => {
              if (!dragId) return
              event.preventDefault()
              setOverId(rule.id)
            }}
            onDrop={(event) => {
              event.preventDefault()
              if (dragId && dragId !== rule.id) onMove(dragId, index)
              finishDrag()
            }}
          >
            <button
              type="button"
              className="rl-grip"
              draggable={reorderable}
              disabled={!reorderable}
              aria-label={t('automations.rules.list.reorder', { name: rule.name })}
              title={
                reorderable
                  ? t('automations.rules.list.dragHint')
                  : t('automations.rules.list.clearToReorder')
              }
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', rule.id)
                setDragId(rule.id)
              }}
              onDragEnd={finishDrag}
              onKeyDown={(event) => {
                if (event.key === 'ArrowUp' && index > 0) {
                  event.preventDefault()
                  onMove(rule.id, index - 1)
                } else if (event.key === 'ArrowDown' && index < rules.length - 1) {
                  event.preventDefault()
                  onMove(rule.id, index + 1)
                }
              }}
            >
              <GripVertical size={15} aria-hidden="true" />
            </button>
            <div className="rl-body">
              <div className="rl-name">
                <span className="rl-name-t">{rule.name}</span>
                {paused && <Badge tone="warn">{t('automations.rules.list.paused')}</Badge>}
                {stop && <Badge>{t('automations.rules.list.stops')}</Badge>}
              </div>
              <p className="rl-sentence">{rule.instructions}</p>
              <span className="a3-muted rl-stats">{matchSummary(rule, t)}</span>
            </div>
            <Switch
              dense
              aria-label={t('automations.rules.list.isOn', { name: rule.name })}
              checked={!paused}
              disabled={busyId === rule.id}
              onChange={() => onToggle(rule)}
            />
            <AutomationMenu
              label={t('automations.rules.list.moreActions', { name: rule.name })}
              items={[
                { label: t('automations.rules.list.edit'), onSelect: () => onEdit(rule) },
                ...(reorderable
                  ? [
                      {
                        label: t('automations.rules.list.moveUp'),
                        disabled: index === 0,
                        onSelect: () => onMove(rule.id, index - 1),
                      },
                      {
                        label: t('automations.rules.list.moveDown'),
                        disabled: index === rules.length - 1,
                        onSelect: () => onMove(rule.id, index + 1),
                      },
                    ]
                  : []),
                {
                  label: t('automations.rules.list.delete'),
                  danger: true,
                  onSelect: () => onDelete(rule),
                },
              ]}
            />
          </li>
        )
      })}
    </ol>
  )
}
