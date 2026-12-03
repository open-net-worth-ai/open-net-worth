/** A recurrence rule in plain words, or null for any rule these rules can't say exactly.
 *  Strict on purpose: a schedule read back wrong is worse than the raw rule. rrule.js's toText()
 *  was tried first: it prints "at 9" for 9:30 and turns "the last Friday" into "on Friday". */
import { t as moduleT, type TFunction } from '../../../i18n'

/** RRULE day code → the weekday key shared with the trigger fields and summary. */
const WEEKDAYS: Record<string, string> = {
  MO: 'mon',
  TU: 'tue',
  WE: 'wed',
  TH: 'thu',
  FR: 'fri',
  SA: 'sat',
  SU: 'sun',
}
const WORKING_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR']
const POSITIONS: Record<string, string> = {
  '1': 'first',
  '2': 'second',
  '3': 'third',
  '4': 'fourth',
  '-1': 'last',
}
const ALLOWED_BY_FREQ: Record<string, string[]> = {
  MINUTELY: [],
  HOURLY: [],
  DAILY: ['BYDAY', 'BYHOUR', 'BYMINUTE'],
  WEEKLY: ['BYDAY', 'BYHOUR', 'BYMINUTE'],
  MONTHLY: ['BYDAY', 'BYMONTHDAY', 'BYSETPOS', 'BYHOUR', 'BYMINUTE'],
  YEARLY: ['BYMONTH', 'BYMONTHDAY', 'BYHOUR', 'BYMINUTE'],
}

type Parts = Record<string, string>

/** `mon` … `sun` → the weekday's name. */
export function weekdayName(code: string, t: TFunction = moduleT) {
  return t(`automations.rrule.weekday.${code}`)
}

export function clockLabel(hour: number, minute: number, t: TFunction = moduleT) {
  const period = hour >= 12 ? t('automations.rrule.pm') : t('automations.rrule.am')
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${period}`
}

/** "A", "A and B", "A, B and C". */
export function joinAnd(items: string[], t: TFunction = moduleT) {
  if (items.length < 2) return items.join('')
  return t('automations.rrule.and', {
    items: items.slice(0, -1).join(', '),
    last: items[items.length - 1]!,
  })
}

/** "1st", "2nd" … in the interface language ("1.", "ngày 1"). */
export function ordinal(value: number, t: TFunction = moduleT) {
  return t('automations.rrule.ordinal', { n: value })
}

/** "Every day", "Every 3 days" — `unit` is second, minute, hour, day, week or month. */
export function everyUnit(interval: number, unit: string, t: TFunction = moduleT) {
  return t(`automations.rrule.every.${unit}`, { n: interval })
}

function numbers(value: string, min: number, max: number): number[] | null {
  const parsed = value.split(',').map((item) => (/^-?\d+$/.test(item) ? Number(item) : NaN))
  return parsed.every((item) => item >= min && item <= max) ? parsed : null
}

function parse(rrule: string): Parts | null {
  const parts: Parts = {}
  for (const field of rrule.split(';')) {
    const [key, value, extra] = field.split('=')
    if (!key || !value || extra !== undefined || key in parts) return null
    parts[key] = value
  }
  return parts
}

function plainDays(value: string): string[] | null {
  const days = value.split(',')
  return days.every((day) => day in WEEKDAYS) ? days : null
}

/** The clock times, '' for none, null for a time these rules can't say exactly. */
function times(parts: Parts, t: TFunction): string | null {
  if (!parts.BYHOUR) return parts.BYMINUTE ? null : ''
  const hours = numbers(parts.BYHOUR, 0, 23)
  const minutes = numbers(parts.BYMINUTE ?? '0', 0, 59)
  const minute = minutes?.[0]
  if (!hours || minute === undefined || minutes?.length !== 1) return null
  return joinAnd(
    hours.map((hour) => clockLabel(hour, minute, t)),
    t,
  )
}

function dailyText(parts: Parts, interval: number, t: TFunction): string | null {
  if (!parts.BYDAY) return everyUnit(interval, 'day', t)
  return interval === 1 && parts.BYDAY === WORKING_DAYS.join(',')
    ? t('automations.rrule.weekdays')
    : null
}

function weeklyText(parts: Parts, interval: number, t: TFunction): string | null {
  if (!parts.BYDAY) return everyUnit(interval, 'week', t)
  const days = plainDays(parts.BYDAY)
  if (!days) return null
  const names = joinAnd(
    days.map((day) => weekdayName(WEEKDAYS[day] ?? day, t)),
    t,
  )
  return interval === 1
    ? t('automations.rrule.everyDays', { days: names })
    : t('automations.rrule.everyOn', { every: everyUnit(interval, 'week', t), day: names })
}

function positionDay(position: string, weekday: string, t: TFunction) {
  return t('automations.rrule.thePositionDay', {
    position: t(`automations.rrule.position.${position}`),
    weekday: weekdayName(weekday, t),
  })
}

/** "the 5th", "the last day", "the first Monday", "the last weekday". */
function monthlyDay(parts: Parts, t: TFunction): string | null {
  if (parts.BYMONTHDAY) {
    if (parts.BYDAY || parts.BYSETPOS) return null
    const days = numbers(parts.BYMONTHDAY, -1, 31)
    if (!days || days.includes(0)) return null
    const named = days.map((day) => (day === -1 ? t('automations.rrule.lastDay') : ordinal(day, t)))
    return t('automations.rrule.theDays', { days: joinAnd(named, t) })
  }
  if (!parts.BYDAY) return parts.BYSETPOS ? null : ''
  if (parts.BYSETPOS) {
    const position = POSITIONS[parts.BYSETPOS]
    if (!position) return null
    if (parts.BYDAY === WORKING_DAYS.join(','))
      return t('automations.rrule.thePositionWeekday', {
        position: t(`automations.rrule.position.${position}`),
      })
    const weekday = WEEKDAYS[parts.BYDAY]
    return weekday ? positionDay(position, weekday, t) : null
  }
  const match = /^(-?\d)([A-Z]{2})$/.exec(parts.BYDAY)
  const position = POSITIONS[match?.[1] ?? '']
  const weekday = WEEKDAYS[match?.[2] ?? '']
  if (!position || !weekday) return null
  return positionDay(position, weekday, t)
}

function monthlyText(parts: Parts, interval: number, t: TFunction): string | null {
  const day = monthlyDay(parts, t)
  if (day === null) return null
  const every = everyUnit(interval, 'month', t)
  return day ? t('automations.rrule.everyOn', { every, day }) : every
}

function yearlyText(parts: Parts, interval: number, t: TFunction): string | null {
  const month = numbers(parts.BYMONTH ?? '', 1, 12)
  const day = numbers(parts.BYMONTHDAY ?? '', 1, 31)
  const monthNumber = month?.[0]
  const dayNumber = day?.[0]
  if (interval !== 1 || month?.length !== 1 || day?.length !== 1) return null
  if (monthNumber === undefined || dayNumber === undefined) return null
  return t('automations.rrule.yearly', {
    month: t(`automations.rrule.month.${monthNumber}`),
    day: dayNumber,
  })
}

export function rruleText(rrule: string, t: TFunction = moduleT): string | null {
  const parts = parse(rrule)
  const freq = parts?.FREQ
  const allowed = freq ? ALLOWED_BY_FREQ[freq] : undefined
  if (!parts || !freq || !allowed) return null
  if (Object.keys(parts).some((key) => !['FREQ', 'INTERVAL', ...allowed].includes(key))) return null
  const interval = numbers(parts.INTERVAL ?? '1', 1, 9999)?.[0]
  if (!interval || parts.INTERVAL?.includes(',')) return null
  if (freq === 'MINUTELY') return everyUnit(interval, 'minute', t)
  if (freq === 'HOURLY') return everyUnit(interval, 'hour', t)
  const byFreq: Record<string, (parts: Parts, interval: number, t: TFunction) => string | null> = {
    DAILY: dailyText,
    WEEKLY: weeklyText,
    MONTHLY: monthlyText,
    YEARLY: yearlyText,
  }
  const text = byFreq[freq]?.(parts, interval, t)
  const time = times(parts, t)
  if (text == null || time === null) return null
  return time ? t('automations.rrule.withTime', { text, times: time }) : text
}
