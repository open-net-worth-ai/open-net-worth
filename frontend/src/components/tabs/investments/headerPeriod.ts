// The Investments header's period tile (issue #244): which window "how did it go?" covers.
// A viewing preference for one tile, not book data, so it lives in localStorage on this device
// (like the Performance chart's range), never the profile.
import type { ReturnPeriod } from '../../../types/portfolio'
import { localIso } from '../../../utils/format'

export type HeaderPeriod =
  | 'TODAY'
  | Extract<ReturnPeriod, '7D' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | 'ALL'>

/** A preset, or an exact window that starts on `since` (its first covered day) and runs to today. */
export type HeaderWindow = { period: HeaderPeriod } | { since: string }

export const HEADER_PERIODS: HeaderPeriod[] = ['TODAY', '7D', '1M', '3M', '6M', 'YTD', '1Y', 'ALL']
export const DEFAULT_HEADER_WINDOW: HeaderWindow = { period: 'TODAY' }

const KEY = 'onw:investments:header-period'
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** A usable "since" date: a real calendar day, not after today. */
export function isValidSince(iso: string, today: string = localIso()): boolean {
  if (!ISO_DAY.test(iso)) return false
  const d = new Date(`${iso}T00:00:00`)
  return !isNaN(d.getTime()) && localIso(d) === iso && iso <= today
}

export function isToday(w: HeaderWindow): boolean {
  return 'period' in w && w.period === 'TODAY'
}

export function sameWindow(a: HeaderWindow, b: HeaderWindow): boolean {
  return 'since' in a ? 'since' in b && a.since === b.since : 'period' in b && a.period === b.period
}

function encode(w: HeaderWindow): string {
  return 'since' in w ? `since:${w.since}` : w.period
}

export function decodeHeaderWindow(stored: string | null): HeaderWindow {
  if (!stored) return DEFAULT_HEADER_WINDOW
  if (stored.startsWith('since:')) {
    const since = stored.slice('since:'.length)
    return isValidSince(since) ? { since } : DEFAULT_HEADER_WINDOW
  }
  const period = HEADER_PERIODS.find((p) => p === stored)
  return period ? { period } : DEFAULT_HEADER_WINDOW
}

export function rememberedHeaderWindow(): HeaderWindow {
  try {
    return decodeHeaderWindow(localStorage.getItem(KEY))
  } catch {
    return DEFAULT_HEADER_WINDOW
  }
}

export function rememberHeaderWindow(w: HeaderWindow): void {
  try {
    localStorage.setItem(KEY, encode(w))
  } catch {
    /* storage unavailable — the choice still holds for this visit */
  }
}

/** The GET /api/returns query for a window (never called for Today: the book answers that). */
export function returnsQuery(w: HeaderWindow, benchmark: string): string {
  const q = new URLSearchParams()
  if ('since' in w) q.set('date_from', w.since)
  else q.set('period', w.period)
  if (benchmark) q.set('benchmark', benchmark)
  return q.toString()
}
