import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Clock3,
  FastForward,
  Hand,
  Pencil,
  Play,
  Square,
  Trash2,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { Automation, AutomationRun } from '../../../api/automations'
import { Button, Modal, PageTabs, Switch, type PermissionMode } from '../../ui'
import { fScheduleWhen, lowerRelativeDay } from '../../../utils/format'
import { AutomationCostPanel } from './AutomationCostPanel'
import { AutomationHistory } from './AutomationHistory'
import { AutomationMenu } from './AutomationMenu'
import { AutomationRunCard } from './AutomationRunCard'
import {
  AutomationTriggerText,
  automationTriggerLabel,
  type AutomationOptions,
} from './AutomationTriggerSummary'
import { useT, type MessageKey, type TFunction } from '../../../i18n'
import { automationDescription, automationName } from './automationDisplay'

export function AutomationDetail({
  automation,
  runs,
  options,
  selectedRunId,
  busy = false,
  onSelectRun,
  onCloseRun,
  onEdit,
  onDelete,
  onRunNow,
  onStopRun,
  onStatusChange,
  onRevoke,
  onBack,
}: {
  automation: Automation
  runs: AutomationRun[]
  options?: AutomationOptions
  selectedRunId: string | null
  busy?: boolean
  onSelectRun: (run: AutomationRun) => void
  onCloseRun: () => void
  onEdit: () => void
  onDelete: () => void
  onRunNow: () => void
  onStopRun: (run: AutomationRun) => void
  onStatusChange: (status: 'active' | 'paused') => void
  onRevoke: (index: number) => void
  onBack?: () => void
}) {
  const t = useT()
  const name = automationName(automation, t)
  const layoutRef = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  const [tab, setTab] = useState<'setup' | 'history'>('setup')
  const [showAll, setShowAll] = useState(false)
  const selectedRun = selectedRunId ? (runs.find((run) => run.id === selectedRunId) ?? null) : null
  const runningRun = runs.find((run) => run.status === 'running') ?? null

  useEffect(() => {
    const element = layoutRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setCompact(entry.contentRect.width < 720)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (compact && selectedRunId) setTab('history')
  }, [compact, selectedRunId])

  const paused = automation.status === 'paused'
  const finished = automation.status === 'completed'
  const longInstructions = automation.instructions.length > 260
  const TriggerIcon = automation.trigger.kind === 'event' ? Zap : Clock3
  return (
    <div className="a3-wrap" data-od-id="automation-detail">
      {onBack && (
        <nav className="a3-crumb" aria-label={t('automations.detail.breadcrumb')}>
          <button type="button" onClick={onBack}>
            {t('automations.detail.crumbRoot')}
          </button>
          <span aria-hidden="true">/</span>
          <span className="cur" aria-current="page">
            {name}
          </span>
        </nav>
      )}
      <div className={`a3-detail-head${compact ? ' compact' : ''}`}>
        <div className="a3-detail-title">
          <h1>{name}</h1>
          <div className="a3-detail-sub">
            {automationDescription(automation, t) || firstSentence(automation.instructions)}
          </div>
        </div>
        <div className="a3-detail-bar">
          <div className="a3-detail-state">
            {finished ? (
              <span className="a3-tag">{t('automations.detail.finished')}</span>
            ) : (
              <Switch
                id={`automation-status-${automation.id}`}
                checked={!paused}
                disabled={busy}
                onChange={() => onStatusChange(paused ? 'active' : 'paused')}
                aria-label={t(
                  paused ? 'automations.detail.resumeAria' : 'automations.detail.pauseAria',
                  { name },
                )}
              />
            )}
            <span>
              {finished
                ? t('automations.detail.stateFinished')
                : paused
                  ? t('automations.detail.statePaused')
                  : automation.next_run_at
                    ? t('automations.detail.stateNext', {
                        when: fScheduleWhen(automation.next_run_at),
                      })
                    : automation.trigger.kind === 'event'
                      ? t('automations.detail.stateEvent')
                      : t('automations.detail.stateManual')}
            </span>
          </div>
          <div className="a3-detail-actions">
            {runningRun ? (
              <Button
                size="sm"
                variant="secondary"
                iconLeft={<Square size={12} aria-hidden="true" />}
                onClick={() => onStopRun(runningRun)}
              >
                {t('automations.detail.stop')}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="primary"
                loading={busy}
                iconLeft={<Play size={12} aria-hidden="true" />}
                onClick={onRunNow}
              >
                {t('automations.detail.runNow')}
              </Button>
            )}
            <AutomationMenu
              label={t('automations.detail.moreActions')}
              items={[
                {
                  label: t('automations.detail.edit'),
                  icon: (
                    <span className="a3-menu-ic">
                      <Pencil size={14} aria-hidden="true" />
                    </span>
                  ),
                  onSelect: onEdit,
                },
                {
                  label: t('automations.detail.delete'),
                  danger: true,
                  icon: (
                    <span className="a3-menu-ic">
                      <Trash2 size={14} aria-hidden="true" />
                    </span>
                  ),
                  onSelect: onDelete,
                },
              ]}
            />
          </div>
        </div>
      </div>
      <div
        ref={layoutRef}
        className={`a3-cols${compact ? ' stacked' : ''}`}
        data-tab={compact ? tab : 'both'}
      >
        {compact && (
          <div className="a3-subtabs">
            <PageTabs
              ariaLabel={t('automations.detail.sectionsAria')}
              value={tab}
              onChange={setTab}
              tabs={[
                { key: 'setup', label: t('automations.detail.tabSetup') },
                { key: 'history', label: t('automations.detail.tabHistory'), badge: runs.length },
              ]}
            />
          </div>
        )}
        <div className="a3-col-setup">
          <DetailSection title={t('automations.detail.instructions')} odId="instructions">
            <div
              // i18n-ignore
              className={`a3-instr${longInstructions ? ' clamped clickable' : ''}`}
              role={longInstructions ? 'button' : undefined}
              tabIndex={longInstructions ? 0 : undefined}
              onClick={() => longInstructions && setShowAll(true)}
              onKeyDown={(event) => {
                if (longInstructions && event.key === 'Enter') setShowAll(true)
              }}
            >
              {automation.instructions}
            </div>
            {longInstructions && (
              <button type="button" className="a3-linkbtn" onClick={() => setShowAll(true)}>
                {t('automations.detail.showAll')}
              </button>
            )}
          </DetailSection>
          <DetailSection title={t('automations.detail.trigger')} odId="trigger">
            <div className="a3-trigger-detail a3-trigger-line">
              <TriggerIcon size={14} aria-hidden="true" />
              <span className="grow">
                <AutomationTriggerText trigger={automation.trigger} options={options} />
              </span>
            </div>
            <div className="a3-block-note">
              {finished
                ? t('automations.detail.noteFinished')
                : paused
                  ? t('automations.detail.notePaused')
                  : automation.trigger.kind === 'event' && automation.trigger.limit !== 'each'
                    ? t('automations.detail.noteBurst')
                    : null}
            </div>
          </DetailSection>
          <DetailSection title={t('automations.detail.model')} odId="model">
            <div className="a3-model-detail">
              <Zap size={14} aria-hidden="true" />
              <b>{automation.model || t('automations.detail.modelDefault')}</b>
              <span>•</span>
              <span>{effortLabel(t, automation.effort)}</span>
            </div>
          </DetailSection>
          <DetailSection title={t('automations.detail.permissionMode')} odId="permission-mode">
            {(() => {
              const mode = permissionModeInfo(automation.permission_mode ?? 'auto')
              const ModeIcon = mode.Icon
              return (
                <div className="a3-model-detail">
                  <ModeIcon size={14} aria-hidden="true" />
                  <b>{t(mode.short)}</b>
                  <span>•</span>
                  <span>{t(mode.description)}</span>
                </div>
              )
            })()}
          </DetailSection>
          <DetailSection title={t('automations.detail.cost')} odId="cost-and-usage">
            <AutomationCostPanel automation={automation} runs={runs} />
          </DetailSection>
          <DetailSection
            title={
              <>
                {t('automations.detail.alwaysAllowed')} <Check size={13} aria-hidden="true" />
              </>
            }
            odId="always-allowed"
          >
            {(automation.always_allowed ?? []).length > 0 && (
              <div className="a3-allow">
                {/* ONE ROW PER TOOL. A grant entry can carry many tools, and collapsing them
                    onto its ``desc`` ("Tools available to the '…' Automation") told the owner
                    nothing about what was actually authorised — this list is the only place
                    those names are visible. Revoke still targets the whole entry, so the row
                    says which entry it belongs to. */}
                {(automation.always_allowed ?? []).flatMap((permission, index) =>
                  (permission.tools?.length ? permission.tools : [null]).map((tool) => (
                    <div
                      // i18n-ignore: a source name compared, not shown
                      className={`a3-allow-row${permission.src === 'Open Net Worth' ? ' internal' : ''}`}
                      key={`${permission.src}-${index}-${tool ?? permission.desc}`}
                    >
                      <span className="mark" style={permissionMarkStyle(permission.src)}>
                        {/* i18n-ignore: a source name compared; ONW is a brand mark */}
                        {permission.src === 'Open Net Worth' ? 'ONW' : initials(permission.src)}
                      </span>
                      <b>{permission.src}</b>
                      <span className="d">{tool ?? permission.desc}</span>
                      <button
                        type="button"
                        className="a3-iconbtn danger revoke"
                        aria-label={t('automations.detail.revokeAria', {
                          source: permission.src,
                          tool: tool ?? permission.desc,
                        })}
                        title={t('automations.detail.revoke')}
                        disabled={busy}
                        onClick={() => onRevoke(index)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )),
                )}
              </div>
            )}
            <div className="a3-block-note">{t('automations.detail.approvalsNote')}</div>
          </DetailSection>
        </div>
        <div className="a3-block a3-col-history" data-od-id="run-history">
          <DetailSection
            title={t('automations.detail.history')}
            meta={t('automations.detail.runCount', { count: runs.length })}
            bare
          >
            <AutomationHistory
              runs={runs}
              selectedRunId={selectedRunId}
              onSelectRun={onSelectRun}
              emptyMessage={emptyHistoryMessage(t, automation)}
            />
          </DetailSection>
          {selectedRun && <AutomationRunCard run={selectedRun} onClose={onCloseRun} />}
          {runs.length > 0 && (
            <div className="a3-history-note">{t('automations.detail.historyNote')}</div>
          )}
        </div>
      </div>
      <Modal open={showAll} size="xl" title={name} onClose={() => setShowAll(false)}>
        <div className="a3-modal-kicker">{t('automations.detail.instructions')}</div>
        <div className="a3-modal-instructions">{automation.instructions}</div>
      </Modal>
    </div>
  )
}

function DetailSection({
  title,
  meta,
  children,
  odId,
  bare = false,
}: {
  title: React.ReactNode
  meta?: string
  children: React.ReactNode
  odId?: string
  bare?: boolean
}) {
  return (
    <section className={bare ? '' : 'a3-block'} data-od-id={odId}>
      <div className="a3-block-h">
        {title}
        {meta && <span className="count">{meta}</span>}
      </div>
      {children}
    </section>
  )
}

const EFFORT_LABELS: Record<string, MessageKey> = {
  low: 'automations.detail.effort.low',
  medium: 'automations.detail.effort.medium',
  high: 'automations.detail.effort.high',
  xhigh: 'automations.detail.effort.xhigh',
  max: 'automations.detail.effort.max',
}

function effortLabel(t: TFunction, value: string) {
  if (!value) return t('automations.detail.effort.medium')
  const known = EFFORT_LABELS[value]
  return known
    ? t(known)
    : t('automations.detail.effort.other', { level: value[0]!.toUpperCase() + value.slice(1) })
}

// Mirrors PermissionModeControl's own icon-per-mode mapping (ui/) — same three-way choice,
// read-only here since this screen doesn't own editing.
const PERMISSION_MODE_INFO: Record<
  PermissionMode,
  { short: MessageKey; description: MessageKey; Icon: LucideIcon }
> = {
  manual: {
    short: 'automations.detail.mode.manual',
    description: 'automations.detail.mode.manualDesc',
    Icon: Hand,
  },
  auto: {
    short: 'automations.detail.mode.auto',
    description: 'automations.detail.mode.autoDesc',
    Icon: FastForward,
  },
  skip: {
    short: 'automations.detail.mode.skip',
    description: 'automations.detail.mode.skipDesc',
    Icon: TriangleAlert,
  },
}
function permissionModeInfo(mode: PermissionMode) {
  return PERMISSION_MODE_INFO[mode]
}
function initials(value: string) {
  return value
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}
function firstSentence(value: string) {
  return (value.trim().split(/(?<=[.!?])\s|\n/)[0] ?? '').trim()
}
function emptyHistoryMessage(t: TFunction, automation: Automation) {
  if (automation.status === 'completed') return t('automations.detail.emptyFinished')
  if (automation.trigger.kind === 'event') return t('automations.detail.emptyEvent')
  if (automation.trigger.kind === 'schedule')
    return t('automations.detail.emptySchedule', {
      when: automation.next_run_at
        ? lowerRelativeDay(fScheduleWhen(automation.next_run_at))
        : automationTriggerLabel(automation.trigger),
    })
  return t('automations.detail.emptyManual')
}
function permissionMarkStyle(source: string): React.CSSProperties {
  const color =
    source === 'Open Net Worth'
      ? 'var(--accent)'
      : source.toLowerCase().includes('telegram')
        ? '#2aabee'
        : source.toLowerCase().includes('gmail')
          ? '#ea4335'
          : 'var(--violet)'
  return {
    color,
    background: `color-mix(in srgb, ${color} 16%, transparent)`,
    borderColor: `color-mix(in srgb, ${color} 40%, transparent)`,
  }
}
