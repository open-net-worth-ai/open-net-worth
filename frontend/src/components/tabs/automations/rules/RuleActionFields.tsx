// The "Then" half of the Rule editor: only the actions this Rule uses, each a small block with its
// label on top, added from "Add action" and removed with ×. The two options under them say how a
// row that already has a category is treated, and whether Rules after this one still run.
import { useState } from 'react'
import { Plus, X } from '../../../../ui/icons'
import { useT } from '../../../../i18n'
import { Checkbox } from '../../../ui'
import { TagField } from '../../accounts/TagField'
import { AnchoredMenu } from '../ComboSelect'
import { Input, OptionSelect } from '../automationFormControls'
import { categoryColors, creators, type RuleChoices } from './ruleCreators'
import { RuleSplitFields } from './RuleSplitFields'
import { blankSplit, type RuleForm } from './ruleModel'

export type { RuleChoices }

type ActionKey = 'category' | 'split' | 'tags' | 'payee' | 'note' | 'memo' | 'route'

interface ActionDef {
  key: ActionKey
  labelKey: string
  removeKey: string
  /** Its label when it takes the place of the exclusive action already shown. */
  insteadKey?: string
}

const ACTIONS: ReadonlyArray<ActionDef> = [
  {
    key: 'category',
    labelKey: 'automations.rules.action.category',
    removeKey: 'automations.rules.action.removeCategory',
    insteadKey: 'automations.rules.action.categoryInstead',
  },
  {
    key: 'split',
    labelKey: 'automations.rules.action.split',
    removeKey: 'automations.rules.action.removeSplit',
    insteadKey: 'automations.rules.action.splitInstead',
  },
  {
    key: 'tags',
    labelKey: 'automations.rules.action.tags',
    removeKey: 'automations.rules.action.removeTags',
  },
  {
    key: 'payee',
    labelKey: 'automations.rules.action.payee',
    removeKey: 'automations.rules.action.removePayee',
  },
  {
    key: 'note',
    labelKey: 'automations.rules.action.note',
    removeKey: 'automations.rules.action.removeNote',
  },
  {
    key: 'memo',
    labelKey: 'automations.rules.action.memo',
    removeKey: 'automations.rules.action.removeMemo',
  },
  {
    key: 'route',
    labelKey: 'automations.rules.action.route',
    removeKey: 'automations.rules.action.removeRoute',
  },
]

/** What clearing an action writes back to the form. */
const CLEARED: Record<ActionKey, Partial<RuleForm>> = {
  category: { category: '' },
  split: { splits: [] },
  tags: { tags: [] },
  payee: { payee: '' },
  note: { noteAppend: '' },
  memo: { memoAppend: '' },
  route: { routeToAccount: '' },
}

function actionInUse(form: RuleForm, key: ActionKey): boolean {
  switch (key) {
    case 'category':
      return Boolean(form.category)
    case 'split':
      return form.splits.length > 0
    case 'tags':
      return form.tags.length > 0
    case 'payee':
      return Boolean(form.payee)
    case 'note':
      return Boolean(form.noteAppend.trim())
    case 'memo':
      return Boolean(form.memoAppend.trim())
    case 'route':
      return Boolean(form.routeToAccount)
  }
}

// A split sets the category per line, so a Rule either sets one category or splits.
const EXCLUSIVE: Partial<Record<ActionKey, ActionKey>> = { category: 'split', split: 'category' }

export function RuleActionFields({
  form,
  choices,
  onChange,
}: {
  form: RuleForm
  choices: RuleChoices
  onChange: (patch: Partial<RuleForm>) => void
}) {
  const t = useT()
  // The actions this rule already uses (or a template asks for); a new rule starts with none.
  const [shown, setShown] = useState<ActionKey[]>(() => {
    const wanted = new Set(form.showActions ?? [])
    return ACTIONS.map(({ key }) => key).filter((key) => actionInUse(form, key) || wanted.has(key))
  })
  // In the order they were added: a later action never jumps above an earlier one.
  const visible = shown.flatMap((key) => ACTIONS.filter((action) => action.key === key))
  // A split sets a category on each line, so it TAKES THE PLACE of "Set category" (and the
  // other way round) — always offered, saying so, never hidden behind the one already there.
  const addable = ACTIONS.filter(({ key }) => !shown.includes(key)).map((action) => {
    const other = EXCLUSIVE[action.key]
    const label =
      other && shown.includes(other) && action.insteadKey ? action.insteadKey : action.labelKey
    return [action.key, t(label)] as const
  })
  const add = (key: ActionKey) => {
    const other = EXCLUSIVE[key]
    setShown((current) => [...current.filter((k) => k !== other), key])
    const patch: Partial<RuleForm> = other && shown.includes(other) ? { ...CLEARED[other] } : {}
    if (key === 'split' && form.splits.length === 0) {
      patch.splits = [blankSplit('fixed'), blankSplit('remainder')]
    }
    if (Object.keys(patch).length) onChange(patch)
  }
  const remove = (key: ActionKey) => {
    setShown((current) => current.filter((k) => k !== key))
    onChange(CLEARED[key])
  }
  const categorised = shown.includes('category') || shown.includes('split')

  return (
    <div className="rl-actions">
      {visible.length === 0 && (
        <p className="a3-muted rl-empty">{t('automations.rules.actions.empty')}</p>
      )}
      {visible.map(({ key, labelKey, removeKey }) => (
        <div className="rl-action" key={key}>
          <div className="rl-action-head">
            <label className="a3-field-label" htmlFor={`rule-${key}`}>
              {t(labelKey)}
            </label>
            <button
              type="button"
              className="rl-icon-btn"
              aria-label={t(removeKey)}
              onClick={() => remove(key)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <ActionControl actionKey={key} form={form} choices={choices} onChange={onChange} />
        </div>
      ))}
      {addable.length > 0 && (
        <AnchoredMenu
          label={t('automations.rules.actions.add')}
          trigger={
            <>
              <Plus size={13} aria-hidden="true" /> {t('automations.rules.actions.add')}
            </>
          }
          items={addable.map(([key, label]) => ({ label, onSelect: () => add(key) }))}
        />
      )}
      {visible.length > 0 && (
        <div className="rl-options">
          {categorised && (
            <Checkbox
              id="rule-override"
              label={t('automations.rules.actions.override')}
              description={t('automations.rules.actions.overrideHelp')}
              checked={form.override}
              onChange={(event) => onChange({ override: event.target.checked })}
            />
          )}
          <Checkbox
            id="rule-stop"
            label={t('automations.rules.actions.stop')}
            description={t('automations.rules.actions.stopHelp')}
            checked={form.stop}
            onChange={(event) => onChange({ stop: event.target.checked })}
          />
        </div>
      )}
    </div>
  )
}

function ActionControl({
  actionKey,
  form,
  choices,
  onChange,
}: {
  actionKey: ActionKey
  form: RuleForm
  choices: RuleChoices
  onChange: (patch: Partial<RuleForm>) => void
}) {
  const t = useT()
  const id = `rule-${actionKey}`
  const make = creators(form, choices)
  switch (actionKey) {
    case 'category':
      return (
        <OptionSelect
          id={id}
          value={form.category}
          options={choices.categories}
          colors={categoryColors(choices.categories)}
          placeholder={t('automations.rules.actions.chooseCategory')}
          needed={!form.category}
          onChange={(category) => onChange({ category })}
          onCreate={make.category}
        />
      )
    case 'split':
      return (
        <RuleSplitFields
          form={form}
          choices={choices}
          onChange={(splits) => onChange({ splits })}
        />
      )
    case 'tags':
      return (
        <TagField
          id={id}
          value={form.tags}
          placeholder={t('automations.rules.actions.tagsPlaceholder')}
          onChange={(tags) => onChange({ tags })}
        />
      )
    case 'payee':
      return (
        <OptionSelect
          id={id}
          value={form.payee}
          options={choices.payees}
          placeholder={t('automations.rules.actions.choosePayee')}
          needed={!form.payee}
          onChange={(payee) => onChange({ payee })}
          onCreate={make.payee}
        />
      )
    case 'note':
      return (
        <Input
          id={id}
          value={form.noteAppend}
          placeholder={t('automations.rules.actions.appendPlaceholder')}
          onChange={(noteAppend) => onChange({ noteAppend })}
        />
      )
    case 'memo':
      return (
        <Input
          id={id}
          value={form.memoAppend}
          placeholder={t('automations.rules.actions.appendPlaceholder')}
          onChange={(memoAppend) => onChange({ memoAppend })}
        />
      )
    case 'route':
      return (
        <>
          <OptionSelect
            id={id}
            value={form.routeToAccount}
            options={choices.accounts}
            placeholder={t('automations.rules.actions.chooseAccount')}
            needed={!form.routeToAccount}
            onChange={(routeToAccount) => onChange({ routeToAccount })}
          />
          <span className="a3-muted rl-action-note">
            {t('automations.rules.actions.routeNote')}
          </span>
        </>
      )
  }
}
