import { ArrowUpDown, ChevronDown, Plus, Search, Wrench } from 'lucide-react'
import { LuciusMark } from '../../../ui/icons'
import type { Automation, AutomationDraft } from '../../../api/automations'
import { AutomationCard } from './AutomationCard'
import { AutomationFinishedSection } from './AutomationFinishedSection'
import { AutomationMenu } from './AutomationMenu'
import { automationTriggerLabel, type AutomationOptions } from './AutomationTriggerSummary'
import { KeepAwakeBanner } from './KeepAwakeBanner'
import { TemplateGallery } from './TemplateGallery'
import { Cluster, EmptyState } from '../../ui'
import { Workflow } from '../../../ui/icons'
import { LuciusCta } from '../../intro/LuciusCta'
import { t as translate, useT, type MessageKey } from '../../../i18n'
import { automationDescription, automationName } from './automationDisplay'
import { Trans } from '../../../i18n/Trans'

const NEW_AUTOMATION_PROMPT =
  'Draft a new automation for me. Ask what it should do and when it should run, then show me the completed draft before creating it.'

const FIRST_AUTOMATION_MESSAGE =
  'Help me set up a useful automation, like logging transactions from my bank emails or a ' +
  'daily briefing. Ask me one thing at a time.'

export type AutomationSort = 'next' | 'recent' | 'cost' | 'name'

const SORT_LABELS: Record<AutomationSort, MessageKey> = {
  next: 'automations.list.sort.next',
  recent: 'automations.list.sort.recent',
  cost: 'automations.list.sort.cost',
  name: 'automations.list.sort.name',
}

function parkedRank(automation: Automation): number {
  if (automation.status === 'completed') return 2
  return automation.status === 'paused' ? 1 : 0
}

export function filterAndSortAutomations(
  automations: Automation[],
  query: string,
  sort: AutomationSort,
  options?: AutomationOptions,
) {
  const needle = query.trim().toLocaleLowerCase()
  const filtered = automations.filter((automation) => {
    // Both the shown (translated) text and the stored one, so either finds it.
    const searchable = [
      automationName(automation, translate),
      automation.name,
      automationDescription(automation, translate),
      automation.description,
      automation.instructions,
      automationTriggerLabel(automation.trigger, options),
    ]
      .join(' ')
      .toLocaleLowerCase()
    return !needle || searchable.includes(needle)
  })
  return filtered.sort((left, right) => {
    // Paused always sinks, whatever the sort. A paused Automation keeps the next_run_at it
    // had when it was paused, so under "Next run" a long-paused one has the oldest date and
    // led the whole list — the things that will NOT run were the first thing you saw.
    const parked = parkedRank(left) - parkedRank(right)
    if (parked !== 0) return parked
    if (sort === 'recent') return timestamp(right.last_run_at) - timestamp(left.last_run_at)
    if (sort === 'cost') return stat(right, 'cost_this_month') - stat(left, 'cost_this_month')
    if (sort === 'name') {
      return automationName(left, translate).localeCompare(
        automationName(right, translate),
        undefined,
        { sensitivity: 'base', numeric: true },
      )
    }
    return (
      timestamp(left.next_run_at, Number.POSITIVE_INFINITY) -
      timestamp(right.next_run_at, Number.POSITIVE_INFINITY)
    )
  })
}

export function AutomationList({
  automations,
  options,
  query,
  onQueryChange,
  sort,
  onSortChange,
  busyId,
  onOpen,
  onRunNow,
  onToggle,
  onEdit,
  onDuplicate,
  onDelete,
  onNew,
  onAskLucius,
  onTemplate,
  onClearFinished,
}: {
  automations: Automation[]
  options?: AutomationOptions
  query: string
  onQueryChange: (query: string) => void
  sort: AutomationSort
  onSortChange: (sort: AutomationSort) => void
  busyId?: string | null
  onOpen: (automation: Automation) => void
  onRunNow: (automation: Automation) => void
  onToggle: (automation: Automation) => void
  onEdit: (automation: Automation) => void
  onDuplicate: (automation: Automation) => void
  onDelete: (automation: Automation) => void
  onNew: () => void
  onAskLucius: (text: string) => void
  onTemplate: (template: AutomationDraft) => void
  onClearFinished: () => void
}) {
  const t = useT()
  const visible = filterAndSortAutomations(automations, query, sort, options)
  const live = visible.filter((automation) => automation.status !== 'completed')
  const finished = visible
    .filter((automation) => automation.status === 'completed')
    .sort((left, right) => timestamp(right.last_run_at) - timestamp(left.last_run_at))
  return (
    <div className="a3-wrap" data-od-id="automations-list">
      <div className="a3-toolbar" data-od-id="list-toolbar">
        <label className="a3-search">
          <Search size={15} strokeWidth={1.6} aria-hidden="true" />
          <span className="ui-visually-hidden">{t('automations.list.searchLabel')}</span>
          <input
            type="search"
            value={query}
            placeholder={t('automations.list.searchPlaceholder')}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </label>
        <span className="grow" />
        <AutomationMenu
          triggerClassName="a3-sort"
          label={t('automations.list.sortLabel')}
          trigger={
            <>
              <ArrowUpDown
                className="a3-toolbar-ic"
                size={15}
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <span className="a3-toolbar-label">
                <Trans
                  k="automations.list.sortBy"
                  values={{ label: t(SORT_LABELS[sort]), b: (c) => <b>{c}</b> }}
                />
              </span>
              <ChevronDown
                className="a3-toolbar-chevron"
                size={12}
                strokeWidth={1.7}
                aria-hidden="true"
              />
            </>
          }
          items={(Object.keys(SORT_LABELS) as AutomationSort[]).map((key) => ({
            label: t(SORT_LABELS[key]),
            checked: sort === key,
            onSelect: () => onSortChange(key),
          }))}
        />
        <AutomationMenu
          triggerClassName="a3-new-button"
          popoverClassName="a3-new-pop"
          label={t('automations.list.new')}
          trigger={
            <>
              <Plus className="a3-toolbar-ic" size={14} aria-hidden="true" />
              <span className="a3-toolbar-label">{t('automations.list.new')}</span>
              <ChevronDown
                className="a3-toolbar-chevron"
                size={12}
                strokeWidth={1.7}
                aria-hidden="true"
              />
            </>
          }
          items={[
            {
              label: t('automations.list.createWithLucius'),
              icon: (
                <span className="a3-menu-ic lucius">
                  <LuciusMark size={13} aria-hidden="true" />
                </span>
              ),
              onSelect: () => onAskLucius(NEW_AUTOMATION_PROMPT),
            },
            {
              label: t('automations.list.setUpManually'),
              icon: (
                <span className="a3-menu-ic">
                  <Wrench size={14} aria-hidden="true" />
                </span>
              ),
              onSelect: onNew,
            },
          ]}
        />
      </div>

      <KeepAwakeBanner />

      {visible.length === 0 &&
        (automations.length === 0 ? (
          <EmptyState
            icon={<Workflow size={28} strokeWidth={1.5} aria-hidden="true" />}
            title={t('automations.list.emptyTitle')}
            body={t('automations.list.emptyBody')}
            action={
              <Cluster gap="--space-3" justify="center">
                <LuciusCta
                  label={t('automations.list.setUpWithLucius')}
                  message={FIRST_AUTOMATION_MESSAGE}
                  onAskLucius={onAskLucius}
                />
              </Cluster>
            }
          />
        ) : (
          <div className="a3-empty">
            <Trans
              k="automations.list.noMatch"
              values={{
                query,
                q: (c) => <span>{c}</span>,
                link: (c) => (
                  <button type="button" className="a3-linkbtn" onClick={() => onQueryChange('')}>
                    {c}
                  </button>
                ),
              }}
            />
          </div>
        ))}
      {live.length > 0 && (
        <div className="a3-list">
          {live.map((automation) => (
            <AutomationCard
              key={automation.id}
              automation={automation}
              options={options}
              busy={busyId === automation.id}
              onOpen={() => onOpen(automation)}
              onRunNow={() => onRunNow(automation)}
              onToggle={() => onToggle(automation)}
              onEdit={() => onEdit(automation)}
              onDuplicate={() => onDuplicate(automation)}
              onDelete={() => onDelete(automation)}
            />
          ))}
        </div>
      )}
      <AutomationFinishedSection
        automations={finished}
        options={options}
        searching={query.trim() !== ''}
        busyId={busyId}
        onOpen={onOpen}
        onRunNow={onRunNow}
        onEdit={onEdit}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
        onClear={onClearFinished}
      />

      <TemplateGallery options={options} onTemplate={onTemplate} />
    </div>
  )
}

function timestamp(value: string | null, fallback = 0) {
  if (!value) return fallback
  const result = Date.parse(value)
  return Number.isFinite(result) ? result : fallback
}

function stat(automation: Automation, key: string) {
  const value = automation.stats[key]
  return typeof value === 'number' ? value : 0
}
