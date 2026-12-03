// Setup nudges — the small card floating in a corner of the app, on every screen, that points
// a new owner at the setups that make Lucius useful away from the app: Telegram, Gmail, and the
// briefing / report / digest Automations.
//
// Several CASES, each its own card, each shown only while its own setup is missing (its STATUS
// decides — a broken connector gets "fix", a missing one "set up", a working one nothing).
// Cadence, so it neither nags nor goes silent:
//   • at most ONE card at a time, the first eligible case in CASE order;
//   • after any dismiss or click-through, no card for QUIET_DAYS;
//   • a dismissed case comes back once after SNOOZE_DAYS; a second dismiss retires it;
//   • a broken connector skips the quiet days (it is news, not a suggestion);
//   • nothing but a broken connector for SETTLE_DAYS after first run — Lucius is still setting
//     up the book then, and a suggestion beside his welcome is one guide too many.
// When on a visit the card may appear (after the screen's own intro or tour) is SetupNudgeCard's.
// Every dismiss / click is one `profile.seen_intros` key, `nudge-<case>-<yyyymmdd>`, so the
// cadence is the same on every device and survives a reload.
import type { Automation } from '../../api/automations'
import type { Connector } from '../tabs/connectors/types'
import { t as moduleT, type TFunction } from '../../i18n'

export type NudgeCase =
  | 'telegram-error'
  | 'email-error'
  | 'telegram'
  | 'gmail'
  | 'daily-briefing'
  | 'mail-digest'
  | 'reports'

export interface NudgeAction {
  label: string
  /** An in-app path: `/connectors?connector=…` or `/automations?template=…`. */
  to: string
}

export interface Nudge {
  case: NudgeCase
  title: string
  body: string
  primary: NudgeAction
  secondary?: NudgeAction
}

export const QUIET_DAYS = 3
export const SNOOZE_DAYS = 14
export const SETTLE_DAYS = 3
const MAX_DISMISSALS = 2
const DAY_MS = 86_400_000

const KEY_RE = /^nudge-([a-z-]+)-(\d{8})$/

/** `nudge-<case>-<yyyymmdd>` for `at`, in the browser's local calendar. */
export function nudgeKey(c: NudgeCase, at: Date): string {
  const y = at.getFullYear()
  const m = String(at.getMonth() + 1).padStart(2, '0')
  const d = String(at.getDate()).padStart(2, '0')
  return `nudge-${c}-${y}${m}${d}`
}

interface Touch {
  case: string
  at: number
}

function touches(seen: readonly string[]): Touch[] {
  const out: Touch[] = []
  for (const key of seen) {
    const m = KEY_RE.exec(key)
    if (!m) continue
    const s = m[2]!
    const at = new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)).getTime()
    out.push({ case: m[1]!, at })
  }
  return out
}

type Health = 'missing' | 'working' | 'error'

function health(connectors: readonly Connector[], kind: string): Health {
  const row = connectors.find((c) => c.kind === kind || c.id === kind)
  if (!row || row.status === 'not_configured') return 'missing'
  return row.status === 'error' ? 'error' : 'working'
}

/** Whether an Automation made from the template (or written by hand to do the same job)
 *  exists. Templates leave no marker on the row, so this reads the job's own words: every
 *  report template names its skill in the instructions, and the name is the template's. */
/** Any live Automation whose name or instructions carries one of `phrases` — an owner's own
 *  "Morning briefing" is a daily briefing as much as the template's "Daily briefing" is. */
function hasAutomation(automations: readonly Automation[], ...phrases: string[]): boolean {
  const ps = phrases.map((p) => p.toLowerCase())
  return automations.some((a) => {
    if (a.status === 'completed') return false
    const text = `${a.name}\n${a.instructions}`.toLowerCase()
    return ps.some((p) => text.includes(p))
  })
}

const tg = (label: string): NudgeAction => ({ label, to: '/connectors?connector=telegram' })
const mail = (label: string): NudgeAction => ({ label, to: '/connectors?connector=email' })
const tpl = (label: string, key: string): NudgeAction => ({
  label,
  to: `/automations?template=${key}`,
})

/** Every case whose setup is missing right now, in the order they are offered. */
export function eligibleNudges(
  connectors: readonly Connector[],
  automations: readonly Automation[],
  t: TFunction = moduleT,
): Nudge[] {
  const telegram = health(connectors, 'telegram')
  const email = health(connectors, 'email')
  const where =
    telegram === 'working' ? t('onboarding.nudge.whereTelegram') : t('onboarding.nudge.whereChat')
  const out: Nudge[] = []

  if (telegram === 'error')
    out.push({
      case: 'telegram-error',
      title: t('onboarding.nudge.telegramError.title'),
      body: t('onboarding.nudge.telegramError.body'),
      primary: tg(t('onboarding.nudge.telegramError.action')),
    })
  if (email === 'error')
    out.push({
      case: 'email-error',
      title: t('onboarding.nudge.emailError.title'),
      body: t('onboarding.nudge.emailError.body'),
      primary: mail(t('onboarding.nudge.emailError.action')),
    })
  if (telegram === 'missing')
    out.push({
      case: 'telegram',
      title: t('onboarding.nudge.telegram.title'),
      body: t('onboarding.nudge.telegram.body'),
      primary: tg(t('onboarding.nudge.telegram.action')),
    })
  if (email === 'missing')
    out.push({
      case: 'gmail',
      title: t('onboarding.nudge.gmail.title'),
      body: t('onboarding.nudge.gmail.body'),
      primary: mail(t('onboarding.nudge.gmail.action')),
    })
  if (!hasAutomation(automations, 'daily briefing', 'morning briefing'))
    out.push({
      case: 'daily-briefing',
      title: t('onboarding.nudge.briefing.title'),
      body: t('onboarding.nudge.briefing.body', { where }),
      primary: tpl(t('onboarding.nudge.briefing.action'), 'daily-briefing'),
    })
  if (email === 'working' && !hasAutomation(automations, 'email finance digest'))
    out.push({
      case: 'mail-digest',
      title: t('onboarding.nudge.digest.title'),
      body: t('onboarding.nudge.digest.body', { where }),
      primary: tpl(t('onboarding.nudge.digest.action'), 'mail_digest'),
    })
  const weekly = !hasAutomation(automations, 'weekly report')
  const monthly = !hasAutomation(automations, 'monthly report')
  if (weekly || monthly) {
    const actions = [
      weekly ? tpl(t('onboarding.nudge.reports.addWeekly'), 'weekly-report') : null,
      monthly ? tpl(t('onboarding.nudge.reports.addMonthly'), 'monthly-report') : null,
    ].filter((a): a is NudgeAction => a !== null)
    out.push({
      case: 'reports',
      title:
        weekly && monthly
          ? t('onboarding.nudge.reports.bothTitle')
          : weekly
            ? t('onboarding.nudge.reports.weeklyTitle')
            : t('onboarding.nudge.reports.monthlyTitle'),
      body:
        weekly && monthly
          ? t('onboarding.nudge.reports.bothBody', { where })
          : weekly
            ? t('onboarding.nudge.reports.weeklyBody', { where })
            : t('onboarding.nudge.reports.monthlyBody', { where }),
      primary: actions[0]!,
      secondary: actions[1],
    })
  }
  return out
}

const URGENT: ReadonlySet<NudgeCase> = new Set(['telegram-error', 'email-error'])

/** The one card to show now, or null — `eligibleNudges` filtered by the cadence above. */
export function pickNudge(
  eligible: readonly Nudge[],
  seen: readonly string[],
  now: Date,
  /** When first run finished (`/api/setup`'s `onboarding_completed_at`); null for a book set
   *  up before the stamp existed, which is long settled. */
  setupDoneAt: string | null = null,
): Nudge | null {
  const t = touches(seen)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const lastAny = t.reduce((max, x) => Math.max(max, x.at), -Infinity)
  const done = setupDoneAt ? Date.parse(setupDoneAt) : NaN
  const settling = now.getTime() - done < SETTLE_DAYS * DAY_MS
  const quiet = settling || today - lastAny < QUIET_DAYS * DAY_MS
  for (const n of eligible) {
    const mine = t.filter((x) => x.case === n.case)
    if (mine.length >= MAX_DISMISSALS) continue
    const last = mine.reduce((max, x) => Math.max(max, x.at), -Infinity)
    if (today - last < SNOOZE_DAYS * DAY_MS) continue
    if (quiet && !URGENT.has(n.case)) continue
    return n
  }
  return null
}

/** `seen` with one more touch of `c` today — one key per case per day, so a double click
 *  never spends the second dismissal. */
export function withTouch(seen: readonly string[], c: NudgeCase, now: Date): string[] {
  return [...new Set([...seen, nudgeKey(c, now)])]
}
