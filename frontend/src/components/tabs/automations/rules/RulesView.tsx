// The Rules view of Automations: transaction rules that run by fixed logic — no AI, instant on
// every new transaction. Owns its list actions and the editor; the rows live in the page's
// `automations` state so a Lucius-made Rule (or any write) shows here without a second fetch.
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Plus, Search, Wrench } from 'lucide-react'
import {
  createRule,
  deleteAutomation,
  reorderRules,
  updateAutomation,
  updateRule,
  type Automation,
} from '../../../../api/automations'
import { authFetch } from '../../../../api/client'
import { useQueryCache } from '../../../../state/queryCache'
import { t as translate, useT } from '../../../../i18n'
import { Button, EmptyState, Modal } from '../../../ui'
import { LuciusMark, Workflow } from '../../../../ui/icons'
import { AutomationMenu } from '../AutomationMenu'
import type { AutomationOptions } from '../AutomationTriggerSummary'
import { RuleEditorModal } from './RuleEditorModal'
import { RuleList } from './RuleList'
import { RuleTemplates } from './RuleTemplates'
import { nextPosition, rulesInOrder, type RuleForm } from './ruleModel'
import { peekRuleSeed, takeRuleSeed } from './ruleSeed'
import './rules.css'

const CATEGORIES_KEY = '/api/categories'

// A message to Lucius, not interface text: it stays English.
const NEW_RULE_PROMPT =
  'Draft a new transaction Rule for me. Ask which transactions it should match and what it should ' +
  'do to them, then show me the completed rule before creating it.'

async function fetchCategories(): Promise<Array<{ id: string; label: string; color?: string }>> {
  const response = await authFetch(CATEGORIES_KEY)
  if (!response.ok) {
    throw new Error(
      translate('automations.rules.view.categoriesFailed', { status: response.status }),
    )
  }
  return (await response.json()) as Array<{ id: string; label: string; color?: string }>
}

const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback

export function RulesView({
  automations,
  setAutomations,
  options,
  onError,
  onAskLucius,
}: {
  automations: Automation[]
  setAutomations: React.Dispatch<React.SetStateAction<Automation[]>>
  options: AutomationOptions
  onError: (message: string | null) => void
  /** Opens Lucius with this message; omitted where there is no chat. */
  onAskLucius?: (text: string) => void
}) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ rule?: Automation; seed?: RuleForm } | null>(() => {
    const seed = peekRuleSeed()
    return seed ? { seed } : null
  })
  const [deleteTarget, setDeleteTarget] = useState<Automation | null>(null)
  useEffect(() => {
    takeRuleSeed()
  }, [])
  const categories = useQueryCache(CATEGORIES_KEY, fetchCategories).data ?? []

  const rules = useMemo(() => rulesInOrder(automations), [automations])
  const needle = query.trim().toLocaleLowerCase()
  const visible = needle
    ? rules.filter((r) => `${r.name} ${r.instructions}`.toLocaleLowerCase().includes(needle))
    : rules

  const replaceRows = (changed: Automation[]) =>
    setAutomations((rows) => rows.map((row) => changed.find((c) => c.id === row.id) ?? row))

  const move = async (id: string, toIndex: number) => {
    const from = rules.findIndex((rule) => rule.id === id)
    if (from < 0 || from === toIndex) return
    const order = [...rules]
    const [moved] = order.splice(from, 1)
    order.splice(toIndex, 0, moved!)
    const previous = rules
    replaceRows(order.map((r, i) => ({ ...r, execution: { ...r.execution, position: i } })))
    onError(null)
    try {
      replaceRows(await reorderRules(order.map((rule) => rule.id)))
    } catch (error) {
      replaceRows(previous)
      onError(messageOf(error, t('automations.rules.view.orderFailed')))
    }
  }

  const toggle = async (rule: Automation) => {
    const status = rule.status === 'paused' ? 'active' : 'paused'
    onError(null)
    setBusyId(rule.id)
    replaceRows([{ ...rule, status }])
    try {
      replaceRows([await updateAutomation(rule.id, { status })])
    } catch (error) {
      replaceRows([rule])
      onError(messageOf(error, t('automations.rules.view.updateFailed')))
    } finally {
      setBusyId(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    onError(null)
    try {
      await deleteAutomation(deleteTarget.id)
      setAutomations((rows) => rows.filter((row) => row.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (error) {
      onError(messageOf(error, t('automations.rules.view.deleteFailed')))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="a3-wrap" data-od-id="rules-list">
      <div className="a3-toolbar" data-od-id="rules-toolbar">
        <label className="a3-search">
          <Search size={15} strokeWidth={1.6} aria-hidden="true" />
          <span className="ui-visually-hidden">{t('automations.rules.view.searchLabel')}</span>
          <input
            type="search"
            value={query}
            placeholder={t('automations.rules.view.searchPlaceholder')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <span className="grow" />
        {onAskLucius ? (
          <AutomationMenu
            triggerClassName="a3-new-button"
            popoverClassName="a3-new-pop"
            label={t('automations.rules.view.newRule')}
            trigger={
              <>
                <Plus className="a3-toolbar-ic" size={14} aria-hidden="true" />
                <span className="a3-toolbar-label">{t('automations.rules.view.newRule')}</span>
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
                label: t('automations.rules.view.createWithLucius'),
                icon: (
                  <span className="a3-menu-ic lucius">
                    <LuciusMark size={13} aria-hidden="true" />
                  </span>
                ),
                onSelect: () => onAskLucius(NEW_RULE_PROMPT),
              },
              {
                label: t('automations.rules.view.setUpManually'),
                icon: (
                  <span className="a3-menu-ic">
                    <Wrench size={14} aria-hidden="true" />
                  </span>
                ),
                onSelect: () => setEditor({}),
              },
            ]}
          />
        ) : (
          <Button
            size="sm"
            variant="primary"
            iconLeft={<Plus size={14} aria-hidden="true" />}
            onClick={() => setEditor({})}
          >
            {t('automations.rules.view.newRule')}
          </Button>
        )}
      </div>
      {rules.length === 0 ? (
        <EmptyState
          icon={<Workflow size={28} strokeWidth={1.5} aria-hidden="true" />}
          title={t('automations.rules.view.emptyTitle')}
          body={t('automations.rules.view.emptyBody')}
        />
      ) : (
        <>
          {visible.length === 0 ? (
            <div className="a3-empty">
              <span>{t('automations.rules.view.noMatch', { query })}</span>.{' '}
              <button type="button" className="a3-linkbtn" onClick={() => setQuery('')}>
                {t('automations.rules.view.clearSearch')}
              </button>
            </div>
          ) : (
            <RuleList
              rules={visible}
              reorderable={!needle}
              busyId={busyId}
              onMove={(id, to) => void move(id, to)}
              onToggle={(rule) => void toggle(rule)}
              onEdit={(rule) => setEditor({ rule })}
              onDelete={setDeleteTarget}
            />
          )}
          <p className="a3-muted rl-note">
            {t('automations.rules.view.noteOrder')}
            <br />
            {t('automations.rules.view.notePayee')}
          </p>
        </>
      )}
      {!needle && (
        <RuleTemplates categories={categories} onTemplate={(seed) => setEditor({ seed })} />
      )}
      {editor && (
        <RuleEditorModal
          rule={editor.rule}
          seed={editor.seed}
          options={options}
          categories={categories}
          position={nextPosition(rules)}
          onClose={() => setEditor(null)}
          onSubmit={async (draft) => {
            if (editor.rule) replaceRows([await updateRule(editor.rule.id, draft)])
            else {
              const saved = await createRule(draft)
              setAutomations((rows) => [...rows, saved])
            }
            setEditor(null)
          }}
        />
      )}
      <Modal
        open={deleteTarget !== null}
        title={t('automations.rules.view.deleteTitle')}
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button onClick={() => setDeleteTarget(null)}>
              {t('automations.rules.view.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={busyId === deleteTarget?.id}
              onClick={() => void confirmDelete()}
            >
              {t('automations.rules.view.deleteRule')}
            </Button>
          </>
        }
      >
        <p>{t('automations.rules.view.deleteBody', { name: deleteTarget?.name ?? '' })}</p>
      </Modal>
    </div>
  )
}
