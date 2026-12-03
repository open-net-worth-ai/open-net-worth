import { conditionIsComplete, readConditions, transactionLabel } from './txnConditions'
import { CONFLICTING_CONDITIONS, conditionConflicts } from './txnConditionConflicts'
import { Clock3, Zap } from 'lucide-react'
import type { AutomationTrigger } from '../../../api/automations'
import { fDateTime } from '../../../utils/format'
import { t as moduleT, useT, type TFunction } from '../../../i18n'
import { clockLabel, everyUnit, joinAnd, ordinal, rruleText, weekdayName } from './rruleText'
import {
  moneyLabel,
  transactionTriggerView,
  triggerAmountCurrency,
} from './automationTriggerPredicates'

export interface AutomationOption {
  id: string
  label: string
}

export interface AutomationOptions {
  accounts: AutomationOption[]
  instruments: AutomationOption[]
  payees?: AutomationOption[]
  base_currency?: string
}

const WEEKDAYS = new Set(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])

function optionLabel(options: AutomationOption[], id: unknown, fallback: string) {
  if (typeof id !== 'string' || !id) return fallback
  return options.find((option) => option.id === id)?.label ?? id
}

function timeLabel(t: TFunction, value?: string) {
  if (!value) return '—'
  const [rawHour = '0', rawMinute = '0'] = value.split(':')
  return clockLabel(Number(rawHour), Number(rawMinute), t)
}

function scheduleLabel(
  trigger: Extract<AutomationTrigger, { kind: 'schedule' }>,
  t: TFunction,
): string {
  const time = timeLabel(t, trigger.time)
  if (trigger.type === 'daily') return t('automations.triggerSummary.daily', { time })
  if (trigger.type === 'weekdays') return t('automations.triggerSummary.weekdays', { time })
  if (trigger.type === 'weekly') {
    const day = String(trigger.day ?? '')
    const name = WEEKDAYS.has(day) ? weekdayName(day, t) : (trigger.day ?? '—')
    return t('automations.triggerSummary.weekly', { day: String(name), time })
  }
  if (trigger.type === 'monthly')
    return t('automations.triggerSummary.monthly', {
      day: ordinal(Number(trigger.day) || 1, t),
      time,
    })
  if (trigger.type === 'interval') return intervalLabel(Number(trigger.seconds || 0), t)
  if (trigger.type === 'once')
    return trigger.at
      ? t('automations.triggerSummary.onceAt', { when: fDateTime(trigger.at, 'short', 'always') })
      : t('automations.triggerSummary.once')
  if (!trigger.rrule) return t('automations.triggerSummary.customCadence')
  return (
    rruleText(trigger.rrule, t) ??
    t('automations.triggerSummary.customCadenceRule', { rule: trigger.rrule })
  )
}

function priceLabel(when: Record<string, unknown>, options: AutomationOptions, t: TFunction) {
  const symbol = optionLabel(
    options.instruments,
    when.symbol,
    t('automations.triggerSummary.aTicker'),
  )
  const value = String(when.value || '—')
  if (when.direction === 'move') return t('automations.triggerSummary.priceMove', { symbol, value })
  if (when.direction === 'rise') return t('automations.triggerSummary.priceRise', { symbol, value })
  if (when.direction === 'fall') return t('automations.triggerSummary.priceFall', { symbol, value })
  if (!when.direction) return t('automations.triggerSummary.priceAny', { symbol })
  const amount = when.value
    ? moneyLabel(triggerAmountCurrency('price', when, options), when.value)
    : '—'
  return when.direction === 'above'
    ? t('automations.triggerSummary.priceAbove', { symbol, amount })
    : t('automations.triggerSummary.priceBelow', { symbol, amount })
}

/** The trigger in words. Pass the component's `t`; the module one is for non-React callers. */
export function automationTriggerLabel(
  trigger: AutomationTrigger,
  options: AutomationOptions = EMPTY_AUTOMATION_OPTIONS,
  t: TFunction = moduleT,
): string {
  if (trigger.kind === 'manual') return t('automations.triggerSummary.manual')
  if (trigger.kind === 'schedule') return scheduleLabel(trigger, t)

  const when = trigger.when
  let label: string
  if (trigger.event === 'txn') {
    const view = transactionTriggerView(when)
    if (view.custom) {
      label = view.exactConditions
        ? t('automations.triggerSummary.customTxnWith', { conditions: view.exactConditions })
        : t('automations.triggerSummary.customTxn')
    } else {
      label = transactionLabel(readConditions(when), options, t)
    }
  } else if (trigger.event === 'balance') {
    const account = optionLabel(
      options.accounts,
      when.account,
      t('automations.triggerSummary.anAccount'),
    )
    const amount = when.amount
      ? moneyLabel(triggerAmountCurrency('balance', when, options), when.amount)
      : '—'
    label =
      when.direction === 'above'
        ? t('automations.triggerSummary.balanceAbove', { account, amount })
        : t('automations.triggerSummary.balanceBelow', { account, amount })
  } else {
    label = priceLabel(when, options, t)
  }
  if (trigger.limit === 'hour') return t('automations.triggerSummary.limitHour', { label })
  if (trigger.limit === 'day') return t('automations.triggerSummary.limitDay', { label })
  return label
}

/** A custom cadence's raw rule, when the label above reads it in words instead of showing it. */
export function automationCustomRule(trigger: AutomationTrigger): string | null {
  if (trigger.kind !== 'schedule' || trigger.type !== 'rrule' || !trigger.rrule) return null
  return rruleText(trigger.rrule) ? trigger.rrule : null
}

/** The trigger in words, with a custom cadence's rule quietly below them. */
export function AutomationTriggerText({
  trigger,
  options = EMPTY_AUTOMATION_OPTIONS,
}: {
  trigger: AutomationTrigger
  options?: AutomationOptions
}) {
  const t = useT()
  const rule = automationCustomRule(trigger)
  return (
    <>
      <span className="a3-trigger-words">{automationTriggerLabel(trigger, options, t)}</span>
      {rule && <span className="a3-trigger-rule">{rule}</span>}
    </>
  )
}

/** The missing fields as ids ('time', 'date and time', …) — compared in code; `fieldName`
 *  puts one in words. */
export function missingTriggerFields(trigger: AutomationTrigger): string[] {
  if (trigger.kind === 'manual') return []
  if (trigger.kind === 'schedule') {
    if (trigger.type === 'once') return trigger.at ? [] : ['date and time']
    if (trigger.type === 'interval') return trigger.seconds ? [] : ['interval']
    if (trigger.type === 'rrule') return trigger.rrule ? [] : ['custom cadence']
    const missing: string[] = []
    if (!trigger.time) missing.push('time')
    if (trigger.type === 'weekly' && !trigger.day) missing.push('weekday')
    if (trigger.type === 'monthly' && !trigger.day) missing.push('day')
    return missing
  }
  if (trigger.event === 'balance') {
    return [
      !trigger.when.account && 'account',
      !trigger.when.direction && 'direction',
      !trigger.when.amount && 'amount',
    ].filter(Boolean) as string[]
  }
  if (trigger.event === 'txn') {
    const conditions = readConditions(trigger.when)
    return [
      !conditions.every(conditionIsComplete) && 'condition',
      conditionConflicts(conditions).length > 0 && CONFLICTING_CONDITIONS,
    ].filter(Boolean) as string[]
  }
  if (trigger.event === 'price') {
    return [
      !trigger.when.symbol && 'ticker',
      !trigger.when.direction && 'direction',
      !trigger.when.value && 'threshold',
    ].filter(Boolean) as string[]
  }
  return []
}

export const EMPTY_AUTOMATION_OPTIONS: AutomationOptions = {
  accounts: [],
  instruments: [],
  payees: [],
}

/** The trigger read back as a sentence, above its fields — and what still blocks saving. */
export function AutomationTriggerSummary({
  trigger,
  options = EMPTY_AUTOMATION_OPTIONS,
}: {
  trigger: AutomationTrigger
  options?: AutomationOptions
}) {
  const t = useT()
  const missing = missingTriggerFields(trigger)
  const toSet = missing.filter((field) => field !== CONFLICTING_CONDITIONS)
  const conflicting = missing.length > toSet.length
  const Icon = trigger.kind === 'event' ? Zap : Clock3
  return (
    <div
      className={`a3-trigger-summary${missing.length ? ' issue' : ''}`}
      data-od-id="trigger-summary"
    >
      <span className="a3-trigger-summary-ic">
        <Icon size={14} strokeWidth={1.6} aria-hidden="true" />
      </span>
      <span className="grow">
        <span className="a3-trigger-summary-text">
          <AutomationTriggerText trigger={trigger} options={options} />
        </span>
        {toSet.length > 0 && (
          <span className="a3-trigger-missing">
            {t('automations.triggerSummary.setBelow', {
              fields: joinAnd(
                toSet.map((field) => fieldName(field, t)),
                t,
              ),
            })}
          </span>
        )}
        {conflicting && (
          <span className="a3-trigger-missing a3-trigger-error">
            {t('automations.triggerSummary.conflicting')}
          </span>
        )}
      </span>
    </div>
  )
}

const FIELD_KEYS: Record<string, string> = {
  'date and time': 'automations.triggerSummary.field.dateTime',
  interval: 'automations.triggerSummary.field.interval',
  'custom cadence': 'automations.triggerSummary.field.customCadence',
  time: 'automations.triggerSummary.field.time',
  weekday: 'automations.triggerSummary.field.weekday',
  day: 'automations.triggerSummary.field.day',
  account: 'automations.triggerSummary.field.account',
  direction: 'automations.triggerSummary.field.direction',
  amount: 'automations.triggerSummary.field.amount',
  condition: 'automations.triggerSummary.field.condition',
  ticker: 'automations.triggerSummary.field.ticker',
  threshold: 'automations.triggerSummary.field.threshold',
}

function fieldName(field: string, t: TFunction) {
  const key = FIELD_KEYS[field]
  return key ? t(key) : field
}

function intervalLabel(seconds: number, t: TFunction) {
  if (!seconds) return t('automations.triggerSummary.everyDash')
  if (seconds % 3600 === 0) return everyUnit(seconds / 3600, 'hour', t)
  if (seconds % 60 === 0) return everyUnit(seconds / 60, 'minute', t)
  return everyUnit(seconds, 'second', t)
}
