import { useState } from 'react'
import { Clock3, Zap } from 'lucide-react'
import { LuciusMark } from '../../../ui/icons'
import type { AutomationEventType, AutomationTrigger, ScheduleType } from '../../../api/automations'
import type { AutomationOptions } from './AutomationTriggerSummary'
import { EMPTY_AUTOMATION_OPTIONS, missingTriggerFields } from './AutomationTriggerSummary'
import {
  instrumentCurrency,
  transactionTriggerView,
  triggerAmountCurrency,
} from './automationTriggerPredicates'
import { Input, OptionSelect, Row, Select } from './automationFormControls'
import { TransactionConditionFields } from './AutomationConditionFields'
import { TickerConfirm, TickerPicker, type PickedInstrument } from './TickerPicker'
import { useT, type TFunction } from '../../../i18n'
import { ordinal, weekdayName } from './rruleText'

// Option lists hold label KEYS; `labelled` puts them in words where they render.
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const SCHEDULES = [
  ['manual', 'automations.trigger.scheduleType.manual'],
  ['interval', 'automations.trigger.scheduleType.interval'],
  ['daily', 'automations.trigger.scheduleType.daily'],
  ['weekdays', 'automations.trigger.scheduleType.weekdays'],
  ['weekly', 'automations.trigger.scheduleType.weekly'],
  ['monthly', 'automations.trigger.scheduleType.monthly'],
  ['once', 'automations.trigger.scheduleType.once'],
  ['custom', 'automations.trigger.custom'],
] as const
// What each Run choice does — nothing that matches is dropped; it only changes how many runs.
const RUN_HINT: Record<'each' | 'hour' | 'day', string> = {
  each: 'automations.trigger.runHint.each',
  hour: 'automations.trigger.runHint.hour',
  day: 'automations.trigger.runHint.day',
}
const LIMITS = [
  ['each', 'automations.trigger.limit.each'],
  ['hour', 'automations.trigger.limit.hour'],
  ['day', 'automations.trigger.limit.day'],
] as const
const HOURLY_SECONDS = 3600
const EVENTS: Array<[AutomationEventType, string]> = [
  ['txn', 'automations.trigger.eventType.txn'],
  ['balance', 'automations.trigger.eventType.balance'],
  ['price', 'automations.trigger.eventType.price'],
]

const labelled = (options: ReadonlyArray<readonly [string, string]>, t: TFunction) =>
  options.map(([value, key]) => [value, t(key)] as const)

export function AutomationTriggerFields({
  trigger,
  onChange,
  options = EMPTY_AUTOMATION_OPTIONS,
  optionsError,
  onRetryOptions,
  onAskForCadence,
}: {
  trigger: AutomationTrigger
  onChange: (trigger: AutomationTrigger, touchedPath: string) => void
  options?: AutomationOptions
  optionsError?: string | null
  onRetryOptions?: () => void
  /** Hand the cadence to Lucius — the caller supplies the draft's context. */
  onAskForCadence?: () => void
}) {
  const t = useT()
  const missing = new Set(missingTriggerFields(trigger))
  // A ticker resolved from the market search this session — not in `options` until they reload.
  const [picked, setPicked] = useState<PickedInstrument[]>([])
  const [choosingTicker, setChoosingTicker] = useState(false)
  const instruments = [...options.instruments, ...picked]
  // Lucius may store an instrument id; the box shows (and the quote looks up) its ticker.
  const rawSymbol = trigger.kind === 'event' ? String(trigger.when.symbol ?? '') : ''
  const tickerText = instruments.find((i) => i.id === rawSymbol)?.label ?? rawSymbol
  const eventMode = trigger.kind === 'event'
  const pickedSchedule = schedulePickerValue(trigger)
  const amountCurrency =
    trigger.kind === 'event' ? triggerAmountCurrency(trigger.event, trigger.when, options) : ''
  const transactionView =
    trigger.kind === 'event' && trigger.event === 'txn'
      ? transactionTriggerView(trigger.when)
      : null
  const setKind = (kind: 'schedule' | 'event') => {
    if (trigger.kind === kind) return
    onChange(
      kind === 'event'
        ? { kind: 'event', event: 'txn', when: {}, limit: 'hour' }
        : { kind: 'schedule', type: 'weekdays', time: '08:00' },
      'trigger.kind',
    )
  }
  const setScheduleType = (value: string) => {
    if (value === 'manual') return onChange({ kind: 'manual' }, 'trigger.kind')
    if (value === 'custom') {
      onAskForCadence?.()
      return
    }
    const type = value as ScheduleType
    const next: Extract<AutomationTrigger, { kind: 'schedule' }> = { kind: 'schedule', type }
    if (type === 'daily' || type === 'weekdays') next.time = '08:00'
    if (type === 'weekly') Object.assign(next, { day: 'mon', time: '08:00' })
    if (type === 'monthly') Object.assign(next, { day: 1, time: '08:00' })
    if (type === 'interval') next.seconds = HOURLY_SECONDS
    onChange(next, trigger.kind === 'schedule' ? 'trigger.type' : 'trigger.kind')
  }
  const setSchedule = (
    patch: Partial<Extract<AutomationTrigger, { kind: 'schedule' }>>,
    path: string,
  ) => trigger.kind === 'schedule' && onChange({ ...trigger, ...patch }, path)
  const setWhen = (patch: Record<string, unknown>, path: string) =>
    trigger.kind === 'event' && onChange({ ...trigger, when: { ...trigger.when, ...patch } }, path)
  const setEventType = (event: AutomationEventType) =>
    onChange(
      {
        kind: 'event',
        event,
        when: {},
        limit: event === 'txn' ? 'hour' : event === 'balance' || event === 'price' ? 'day' : 'each',
      },
      'trigger.event',
    )

  return (
    <div className="a3-trigger-details" id="a3-trigger-details" data-od-id="trigger-details">
      <div
        className="a3-seg"
        role="radiogroup"
        aria-label={t('automations.trigger.typeAria')}
        data-od-id="trigger-row"
      >
        <button
          type="button"
          role="radio"
          aria-checked={!eventMode}
          className={`a3-seg-btn${!eventMode ? ' on' : ''}`}
          onClick={() => setKind('schedule')}
        >
          <Clock3 size={13} aria-hidden="true" /> {t('automations.trigger.schedule')}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={eventMode}
          className={`a3-seg-btn${eventMode ? ' on' : ''}`}
          onClick={() => setKind('event')}
        >
          <Zap size={13} aria-hidden="true" /> {t('automations.trigger.event')}
        </button>
      </div>
      {optionsError && (
        <div className="a3-option-error" role="alert">
          <span>{optionsError}</span>
          {onRetryOptions && (
            <button type="button" className="a3-linkbtn" onClick={onRetryOptions}>
              {t('automations.trigger.retry')}
            </button>
          )}
        </div>
      )}
      {eventMode && trigger.kind === 'event' ? (
        <div className="a3-trows">
          <Row label={t('automations.trigger.event')} htmlFor="automation-event" required>
            <Select
              id="automation-event"
              value={transactionView?.custom ? 'custom' : trigger.event}
              options={labelled(
                transactionView?.custom
                  ? [...EVENTS, ['custom', 'automations.trigger.custom']]
                  : EVENTS,
                t,
              )}
              onChange={(value) => {
                if (value !== 'custom') setEventType(value as AutomationEventType)
              }}
            />
          </Row>
          {transactionView?.custom && (
            <Row label={t('automations.trigger.conditions')} htmlFor="automation-custom-conditions">
              <output id="automation-custom-conditions" className="a3-muted">
                {transactionView.exactConditions}
              </output>
            </Row>
          )}
          {trigger.event === 'txn' && !transactionView?.custom && (
            <TransactionConditionFields
              when={trigger.when}
              accounts={options.accounts}
              payees={options.payees ?? []}
              baseCurrency={options.base_currency}
              onChange={setWhen}
            />
          )}
          {trigger.event === 'balance' && (
            <>
              <Row label={t('automations.trigger.account')} htmlFor="automation-account" required>
                <OptionSelect
                  needed={missing.has('account')}
                  id="automation-account"
                  value={trigger.when.account}
                  options={options.accounts}
                  placeholder={t('automations.trigger.chooseAccount')}
                  onChange={(value) => setWhen({ account: value }, 'trigger.when.account')}
                />
              </Row>
              <Row
                label={t('automations.trigger.direction')}
                htmlFor="automation-direction"
                required
              >
                <Select
                  needed={missing.has('direction')}
                  id="automation-direction"
                  value={String(trigger.when.direction ?? '')}
                  placeholder={t('automations.trigger.chooseDirection')}
                  options={labelled(CROSS_DIRECTION, t)}
                  onChange={(value) => setWhen({ direction: value }, 'trigger.when.direction')}
                />
              </Row>
              <Row
                label={t('automations.trigger.amount')}
                htmlFor="automation-amount"
                required
                unit={amountCurrency}
              >
                <Input
                  needed={missing.has('amount')}
                  id="automation-amount"
                  type="number"
                  value={trigger.when.amount}
                  onChange={(value) => setWhen({ amount: value }, 'trigger.when.amount')}
                />
              </Row>
            </>
          )}
          {trigger.event === 'price' && (
            <>
              <Row
                label={t('automations.trigger.ticker')}
                htmlFor="automation-symbol"
                required
                below={
                  <TickerConfirm
                    ticker={choosingTicker ? '' : tickerText}
                    onCurrency={(ticker, currency) => {
                      if (!instrumentCurrency(instruments, ticker))
                        setPicked((list) => [...list, { id: ticker, label: ticker, currency }])
                    }}
                    onSearchAgain={() => {
                      setWhen({ symbol: '' }, 'trigger.when.symbol')
                      document.getElementById('automation-symbol')?.focus()
                    }}
                  />
                }
              >
                <TickerPicker
                  needed={missing.has('holding')}
                  id="automation-symbol"
                  value={tickerText}
                  onOpenChange={setChoosingTicker}
                  instruments={instruments}
                  onChange={(ticker, instrument) => {
                    if (instrument) {
                      setPicked((list) => [...list, instrument])
                      // A market pick just created the instrument: reload the choices so the
                      // summary above names its currency too.
                      onRetryOptions?.()
                    }
                    setWhen({ symbol: ticker }, 'trigger.when.symbol')
                  }}
                />
              </Row>
              <Row
                label={t('automations.trigger.direction')}
                htmlFor="automation-price-direction"
                required
              >
                <Select
                  needed={missing.has('direction')}
                  id="automation-price-direction"
                  value={String(trigger.when.direction ?? '')}
                  placeholder={t('automations.trigger.chooseDirection')}
                  options={labelled(PRICE_DIRECTION, t)}
                  onChange={(value) => setWhen({ direction: value }, 'trigger.when.direction')}
                />
              </Row>
              <Row
                label={t('automations.trigger.threshold')}
                htmlFor="automation-value"
                required
                unit={
                  PERCENT_PRICE_DIRECTIONS.has(String(trigger.when.direction ?? ''))
                    ? t('automations.trigger.vsPriorClose')
                    : triggerAmountCurrency('price', trigger.when, { ...options, instruments }) ||
                      undefined
                }
              >
                <Input
                  needed={missing.has('threshold')}
                  id="automation-value"
                  type="number"
                  min={0}
                  placeholder={
                    PERCENT_PRICE_DIRECTIONS.has(String(trigger.when.direction ?? ''))
                      ? t('automations.trigger.thresholdExample')
                      : t('automations.trigger.price')
                  }
                  value={trigger.when.value}
                  onChange={(value) => setWhen({ value }, 'trigger.when.value')}
                />
              </Row>
            </>
          )}
          <Row
            label={t('automations.trigger.run')}
            htmlFor="automation-limit"
            below={<span className="a3-muted">{t(RUN_HINT[trigger.limit])}</span>}
          >
            <Select
              id="automation-limit"
              value={trigger.limit}
              options={labelled(LIMITS, t)}
              onChange={(value) =>
                onChange({ ...trigger, limit: value as 'each' | 'hour' | 'day' }, 'trigger.limit')
              }
            />
          </Row>
        </div>
      ) : (
        <div className="a3-trows">
          <Row
            label={t('automations.trigger.repeats')}
            htmlFor="automation-schedule-type"
            required
            below={
              onAskForCadence ? (
                <button
                  type="button"
                  className="a3-linkbtn a3-lucius-link"
                  onClick={onAskForCadence}
                >
                  <LuciusMark size={12} aria-hidden="true" />
                  {t('automations.trigger.askLucius')}
                </button>
              ) : undefined
            }
          >
            <Select
              id="automation-schedule-type"
              value={pickedSchedule}
              options={labelled(SCHEDULES, t)}
              onChange={setScheduleType}
            />
          </Row>
          {trigger.kind === 'schedule' && trigger.type === 'weekly' && (
            <Row label={t('automations.trigger.on')} htmlFor="automation-weekday" required>
              <Select
                id="automation-weekday"
                value={String(trigger.day ?? 'mon')}
                options={DAYS.map((day) => [day, weekdayName(day, t)] as const)}
                onChange={(value) => setSchedule({ day: value }, 'trigger.day')}
              />
            </Row>
          )}
          {trigger.kind === 'schedule' && trigger.type === 'monthly' && (
            <Row label={t('automations.trigger.onThe')} htmlFor="automation-monthday" required>
              <Select
                id="automation-monthday"
                value={String(trigger.day ?? 1)}
                options={Array.from(
                  { length: 28 },
                  (_, index) => [String(index + 1), ordinal(index + 1, t)] as const,
                )}
                onChange={(value) => setSchedule({ day: Number(value) }, 'trigger.day')}
              />
            </Row>
          )}
          {trigger.kind === 'schedule' &&
            ['daily', 'weekdays', 'weekly', 'monthly'].includes(trigger.type) && (
              <Row label={t('automations.trigger.at')} htmlFor="automation-hour" required>
                <TimePick
                  value={trigger.time ?? '09:00'}
                  needed={missing.has('time')}
                  onChange={(value) => setSchedule({ time: value }, 'trigger.time')}
                />
              </Row>
            )}
          {trigger.kind === 'schedule' && trigger.type === 'once' && (
            <>
              <Row label={t('automations.trigger.on')} htmlFor="automation-once-date" required>
                <Input
                  needed={missing.has('date and time')}
                  id="automation-once-date"
                  type="date"
                  value={(trigger.at ?? '').split('T')[0]}
                  onChange={(value) =>
                    setSchedule(
                      { at: `${value}T${(trigger.at ?? '').split('T')[1] || '09:00'}` },
                      'trigger.at',
                    )
                  }
                />
              </Row>
              <Row label={t('automations.trigger.at')} htmlFor="automation-once-hour" required>
                <TimePick
                  value={(trigger.at ?? '').split('T')[1] || '09:00'}
                  needed={missing.has('date and time')}
                  idPrefix="automation-once"
                  onChange={(value) =>
                    setSchedule(
                      { at: `${(trigger.at ?? '').split('T')[0] || ''}T${value}` },
                      'trigger.at',
                    )
                  }
                />
              </Row>
            </>
          )}
        </div>
      )}
    </div>
  )
}

const CROSS_DIRECTION = [
  ['', 'automations.trigger.chooseDirection'],
  ['below', 'automations.trigger.cross.below'],
  ['above', 'automations.trigger.cross.above'],
] as const
const PRICE_DIRECTION = [
  ['', 'automations.trigger.chooseDirection'],
  ['below', 'automations.trigger.priceDir.below'],
  ['above', 'automations.trigger.priceDir.above'],
  ['fall', 'automations.trigger.priceDir.fall'],
  ['rise', 'automations.trigger.priceDir.rise'],
  ['move', 'automations.trigger.priceDir.move'],
] as const
const PERCENT_PRICE_DIRECTIONS = new Set(['move', 'rise', 'fall'])

function TimePick({
  value,
  onChange,
  needed = false,
  idPrefix = 'automation',
}: {
  value: string
  onChange: (value: string) => void
  needed?: boolean
  idPrefix?: string
}) {
  const t = useT()
  const [hour24 = '09', minute = '00'] = value.split(':')
  const numericHour = Number(hour24)
  const period = numericHour >= 12 ? 'PM' : 'AM'
  const hour = String(numericHour % 12 || 12).padStart(2, '0')
  const apply = (nextHour: string, nextMinute: string, nextPeriod: string) => {
    const baseHour = (Number(nextHour) % 12) + (nextPeriod === 'PM' ? 12 : 0)
    onChange(`${String(baseHour).padStart(2, '0')}:${nextMinute}`)
  }
  return (
    <div className="a3-timepick">
      <select
        id={`${idPrefix}-hour`}
        className={`a3-mini-select${needed ? ' needed' : ''}`}
        value={hour}
        onChange={(event) => apply(event.target.value, minute, period)}
      >
        {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0')).map(
          (item) => (
            <option key={item}>{item}</option>
          ),
        )}
      </select>
      <span className="sep">:</span>
      <select
        aria-label={t('automations.trigger.minute')}
        className={`a3-mini-select${needed ? ' needed' : ''}`}
        value={minute}
        onChange={(event) => apply(hour, event.target.value, period)}
      >
        {Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0')).map(
          (item) => (
            <option key={item}>{item}</option>
          ),
        )}
      </select>
      <select
        aria-label={t('automations.trigger.amPm')}
        className={`a3-mini-select${needed ? ' needed' : ''}`}
        value={period}
        onChange={(event) => apply(hour, minute, event.target.value)}
      >
        <option value="AM">{t('automations.rrule.am')}</option>
        <option value="PM">{t('automations.rrule.pm')}</option>
      </select>
    </div>
  )
}

function schedulePickerValue(trigger: AutomationTrigger): string {
  if (trigger.kind === 'manual') return 'manual'
  if (trigger.kind !== 'schedule') return 'manual'
  if (trigger.type === 'rrule') return 'custom'
  if (trigger.type === 'interval' && Number(trigger.seconds) !== HOURLY_SECONDS) {
    return 'custom'
  }
  return trigger.type
}
