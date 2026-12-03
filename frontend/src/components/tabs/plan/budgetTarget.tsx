// plan/budgetTarget.tsx — TargetView (read-only) + TargetEditor (set-aside vs refill,
// cadence, ring, breakdown, snooze, per-category auto-assign) ported verbatim from
// budget.jsx, PLUS the Notes section at the foot of the modal (owner-approved + money-moves
// handoff): a "NOTES" label + "Enter a note…" textarea, shown in both view and edit states.
import { useState, useRef, useEffect } from 'react'
import type { ReactNode } from 'react'
import * as PD from './planData'
import { fDate, getCurrencySymbol, parseDate } from '../../../utils/format'
import { X, Chevron, Arrow } from './icons'
import type { LocalCat } from './useBudgetModel'
import { Button, DateField, Meter, Switch } from '../../ui'
import { ColorIcon } from './budgetParts'
import { PlanningModal } from './PlanningModal'
import { t as tNow, useT, type TFunction } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

const fMoney = (n: number) => PD.fBaseCents(n)
const CAD_WORD: Record<string, string> = { weekly: 'week', monthly: 'month', yearly: 'year' }
// Display names for WEEKDAYS (same order; the English names stay the select's VALUES).
const WEEKDAY_KEYS = [
  'plan.target.weekday.mon',
  'plan.target.weekday.tue',
  'plan.target.weekday.wed',
  'plan.target.weekday.thu',
  'plan.target.weekday.fri',
  'plan.target.weekday.sat',
  'plan.target.weekday.sun',
]
const weekdayLabel = (tr: TFunction, name: string) => {
  const i = WEEKDAYS.indexOf(name)
  return i < 0 ? name : tr(WEEKDAY_KEYS[i]!)
}
/** The day-of-month ordinal in the interface language ("15th", "15.", "15"). */
const ordinalLabel = (tr: TFunction, n: number) => tr('plan.target.ordinal', { n })

// ── Target deadlines (handoff delta #13) — weekday names (Monday=0, matching the backend's
// `due_weekday`) + the ordinal-suffix helper, ported verbatim from prototype/plan/budget.jsx :383-384.
export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]
export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'],
    v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0] || 'th')
}

// Pure — the target-deadline subtitle (handoff delta #13, display-only; mirrors prototype
// budget.jsx TargetEditor's `vSub` exactly, incl. its unset-defaults): weekly → the due
// weekday name (unset → the server's own Monday default); monthly → the ordinal day, OR "last
// day" for -1/unset; yearly → the annual date, OR "end of the year" when unset; custom → its
// own repeat/by-date phrasing, unchanged. Split out so it's testable without mounting the view.
export function targetSubtitle(
  cat: Pick<LocalCat, 'cad' | 'rep' | 'due' | 'dueWeekday' | 'dueDay' | 'everyUnit'>,
  tr: TFunction = tNow,
): string {
  if (cat.cad === 'custom') {
    const vDueLabel = parseDate(cat.due || '') ? fDate(cat.due!, 'short', 'always') : ''
    return cat.rep
      ? tr('plan.target.sub.repeating')
      : tr('plan.target.sub.byDate', { date: vDueLabel })
  }
  if (cat.cad === 'weekly')
    return tr('plan.target.sub.every', {
      day: weekdayLabel(tr, cat.dueWeekday != null ? WEEKDAYS[cat.dueWeekday]! : 'Monday'),
    })
  if (cat.cad === 'monthly')
    return cat.dueDay != null && cat.dueDay !== -1
      ? tr('plan.target.sub.byDayOfMonth', { day: ordinalLabel(tr, cat.dueDay) })
      : tr('plan.target.sub.byLastDay')
  if (cat.cad === 'yearly')
    return cat.due
      ? tr('plan.target.sub.byDateYearly', { date: fDate(cat.due, 'short', 'never') })
      : tr('plan.target.sub.byEndOfYear')
  return tr('plan.target.sub.byEndOfPeriod', { period: tr(cadWordKey(cat.cad ?? undefined)) })
}

function cadWordKey(cad: string | undefined): string {
  const w = CAD_WORD[cad || 'monthly'] || 'month'
  return `plan.target.cadWord.${w}`
}

// ── Target-deadline "don't stamp defaults" guard (handoff regression FEB-04) — a legacy
// target saved before due-day presets existed carries NO due_weekday/due_day; the editor still
// needs SOME value to show in its Every/By select (targetSubtitle's own Monday/last-day
// default), but must not SEND that display default back to the server on a save that never
// touched the control. Pure + exported so the "only send when the loaded target had one, or
// the user actually changed the control this session" rule is testable without mounting the
// modal. ────────────────────────────────────────────────────────────────────────────────────
export function resolveDueWeekdayForSave(
  cad: string,
  dow: string,
  dowTouched: boolean,
  catDueWeekday: number | null | undefined,
): number | undefined {
  if (cad !== 'weekly') return undefined
  if (catDueWeekday == null && !dowTouched) return undefined
  return WEEKDAYS.indexOf(dow)
}
export function resolveDueDayForSave(
  cad: string,
  dom: string,
  domTouched: boolean,
  catDueDay: number | null | undefined,
): number | undefined {
  if (cad !== 'monthly') return undefined
  if (catDueDay == null && !domTouched) return undefined
  return dom === 'last' ? -1 : Number(dom)
}

// ── Read-only target view (auto-assign list + cover/fund/move callouts) ────────
// ── Side-panel cards (owner, 2026-09-25 — YNAB's inspector): each section is its own collapsible
// card — header = title + chevron, with an optional right-hand slot (the balance pill) — so the
// panel reads as distinct surfaces on a tinted tray instead of one long flat sheet.
export function TgtCard({
  title,
  icon,
  right,
  children,
}: {
  title: string
  icon?: ReactNode
  right?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)
  return (
    <section className="pl-tgt-card">
      <div className="pl-tgt-card-head">
        <button
          className="pl-tgt-card-toggle"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          {icon}
          <span>{title}</span>
          <span className={'pl-tgt-card-chev' + (open ? '' : ' collapsed')}>
            <Chevron dir="down" size={14} />
          </span>
        </button>
        {right}
      </div>
      {open && <div className="pl-tgt-card-body">{children}</div>}
    </section>
  )
}

function BalanceCard({ cat }: { cat: LocalCat }) {
  const t = useT()
  const rollover = cat.available - cat.assigned - cat.activity
  const balTone = cat.available < -0.005 ? 'bad' : cat.available > 0.005 ? 'good' : 'zero'
  return (
    <TgtCard
      title={t('plan.target.balance.title')}
      right={<span className={'pl-tgt-bal ' + balTone}>{fMoney(cat.available)}</span>}
    >
      <div className="pl-tgt-rows pl-tgt-bal-rows">
        <div className="pl-tgt-row">
          <span>{t('plan.target.balance.leftOver')}</span>
          <b>{fMoney(rollover)}</b>
        </div>
        <div className="pl-tgt-row">
          <span>{t('plan.target.balance.assigned')}</span>
          <b className="pos">+{fMoney(cat.assigned)}</b>
        </div>
        <div className="pl-tgt-row">
          <span>{t('plan.target.balance.spent')}</span>
          <b>{Math.abs(cat.activity) < 0.005 ? fMoney(0) : fMoney(cat.activity)}</b>
        </div>
      </div>
    </TgtCard>
  )
}

// No target yet: a question and one button, never a pre-filled draft form that reads as if a
// target were already set (owner, 2026-09-25 — the "did I really set that?" confusion).
function TargetEmpty({ label, onCreate }: { label: string; onCreate: () => void }) {
  const t = useT()
  return (
    <div className="pl-tgt-empty">
      <div className="pl-tgt-empty-q">{t('plan.target.empty.question', { label })}</div>
      <div className="pl-tgt-empty-txt">{t('plan.target.empty.body')}</div>
      <Button variant="secondary" size="dense" onClick={onCreate}>
        {t('plan.target.empty.create')}
      </Button>
    </div>
  )
}

// Display names of the auto-assign rows; the English labels themselves are dispatch keys
// (`useBudgetModel.moneyOp`) and are never translated.
const AUTO_ROW_KEYS: Record<string, string> = {
  Underfunded: 'plan.target.auto.underfunded',
  'Assigned Last Month': 'plan.target.auto.assignedLastMonth',
  'Spent Last Month': 'plan.target.auto.spentLastMonth',
  'Average Assigned': 'plan.target.auto.averageAssigned',
  'Average Spent': 'plan.target.auto.averageSpent',
  'Reset Available Amount': 'plan.target.auto.resetAvailable',
  'Reset Assigned Amount': 'plan.target.auto.resetAssigned',
}

const BOLT = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M13 2L4.5 13.5H11l-1 8.5L19.5 10H13z" />
  </svg>
)

function TargetView({
  cat,
  onEdit,
  onFund,
  onMoney,
  onSnooze,
}: {
  cat: LocalCat
  onEdit: () => void
  onFund: (msg: string) => void
  onMoney: (key: string, kind: string, amount?: number) => void
  onSnooze?: (snooze: boolean) => void
}) {
  const t = useT()
  const [snoozed, setSnoozed] = useState(!!cat.snoozed)
  const vRefill = cat.tt === 'refill'
  const vBalance = cat.tt === 'balance'
  // Both 'refill' and 'balance' measure the Available balance (not this month's Assigned).
  const vMeasuresAvail = vRefill || vBalance
  const vAmt = cat.tamt != null ? cat.tamt : cat.target || 0
  const { monthlyTarget: vMonthlyTarget, funded: vFunded, toGo: vToGo } = PD.targetProgress(cat)
  // A savings goal ('balance') is never "over target" — reaching it early is just done.
  const vOverBy = vRefill ? Math.max(0, cat.available - vMonthlyTarget) : 0
  const vPct = vMonthlyTarget > 0 ? Math.min(100, Math.max(0, (vFunded / vMonthlyTarget) * 100)) : 0
  const vRing =
    cat.available < -0.005
      ? 'var(--bad)'
      : vToGo > 0.005
        ? 'var(--warn)'
        : vOverBy > 0.005
          ? '#5aa9f0'
          : 'var(--good)'
  const vComplete = cat.available >= -0.005 && vToGo <= 0.005 && vOverBy <= 0.005
  const vCadWord = CAD_WORD[cat.cad || 'monthly'] || 'month'
  const vAmount = fMoney(vAmt)
  const vEveryN = cat.every || 1
  const vEveryPeriod =
    vEveryN > 1
      ? t(cat.everyUnit === 'year' ? 'plan.target.everyYears' : 'plan.target.everyMonths', {
          count: vEveryN,
        })
      : t(cat.everyUnit === 'year' ? 'plan.target.cadWord.year' : 'plan.target.cadWord.month')
  const vTitle = vBalance
    ? t('plan.target.title.balance', { amount: vAmount })
    : cat.cad === 'custom'
      ? cat.rep
        ? t(vRefill ? 'plan.target.title.fillEvery' : 'plan.target.title.setAsideEvery', {
            amount: vAmount,
            period: vEveryPeriod,
          })
        : t(vRefill ? 'plan.target.title.fill' : 'plan.target.title.setAside', {
            amount: vAmount,
          })
      : t(`plan.target.title.${vRefill ? 'fillEach' : 'setAsideEach'}.${vCadWord}`, {
          amount: vAmount,
        })
  // Target deadline subtitle (handoff delta #13) — pure helper, unit-tested standalone.
  const vSub = targetSubtitle(cat, t)
  // Same labels, order and grouping as the month-level rail (budgetParts.buildAutoAssignItems)
  // and as real YNAB — owner ask, 2026-09-15: this per-envelope pane had drifted into its own
  // sentence-case wording for the identical set of actions. These strings are ALSO the dispatch
  // keys `useBudgetModel.moneyOp` switches on, so they are renamed in lockstep there.
  const autoRows: Array<[string] | [string, number] | [string, number, string]> = [
    ['Underfunded', PD.envelopeUnderfunded(vToGo, cat.available)],
    ['__div'],
    ['Assigned Last Month', cat.assigned],
    ['Spent Last Month', Math.abs(cat.activity)],
    ['Average Assigned', cat.assigned],
    ['Average Spent', Math.abs(cat.activity)],
    ['__div'],
    ['Reset Available Amount', 0, 'Reset ' + cat.label + ' available to ' + fMoney(0)],
    ['Reset Assigned Amount', 0, 'Reset ' + cat.label + ' assigned to ' + fMoney(0)],
  ]
  return (
    <>
      <BalanceCard cat={cat} />
      <TgtCard title={t('plan.target.card')}>
        {!cat.target ? (
          <TargetEmpty label={cat.label} onCreate={onEdit} />
        ) : (
          <div className="pl-tgt-view">
            <div className="pl-tgt-vtitle">{vTitle}</div>
            <div className="pl-tgt-vsub">{vSub}</div>
            <div className="pl-tgt-vring">
              <Meter
                variant="ring"
                size="lg"
                value={vPct}
                color={vRing}
                complete={vComplete}
                ariaLabel={
                  vComplete
                    ? t('plan.target.met')
                    : t('plan.target.progress', { pct: Math.round(vPct) })
                }
              />
            </div>
            {cat.available < -0.005 ? (
              <div className="pl-tgt-callout bad">
                {/* The button below fires immediately (no confirm — it is undoable), so the price
                belongs beside it: covering an overspend COSTS Ready to Assign dollar for dollar
                under the restored identity (ADR 2026-09-09), the reverse of the one-day rule
                where it was free. */}
                <div className="pl-tgt-callout-txt">
                  <Trans
                    k="plan.target.callout.cover"
                    values={{ amount: <b>{fMoney(-cat.available)}</b> }}
                  />
                </div>
                <button className="pl-tgt-assign" onClick={() => onMoney(cat.key, 'cover')}>
                  {t('plan.target.callout.coverBtn', { amount: fMoney(-cat.available) })}
                </button>
              </div>
            ) : vToGo > 0.005 ? (
              <div className="pl-tgt-callout warn">
                <div className="pl-tgt-callout-txt">
                  <Trans
                    k="plan.target.callout.assign"
                    values={{ b: (c) => <b>{c}</b>, amount: fMoney(vToGo) }}
                  />
                </div>
                <button className="pl-tgt-assign" onClick={() => onMoney(cat.key, 'fund')}>
                  {t('plan.target.callout.assignBtn', { amount: fMoney(vToGo) })}
                </button>
              </div>
            ) : vOverBy > 0.005 ? (
              <div className="pl-tgt-callout over">
                <div className="pl-tgt-callout-txt">
                  <Trans
                    k="plan.target.callout.over"
                    values={{ amount: <b>{fMoney(vOverBy)}</b> }}
                  />
                </div>
                <button className="pl-tgt-assign" onClick={() => onMoney(cat.key, 'move')}>
                  {t('plan.target.callout.moveBtn', { amount: fMoney(vOverBy) })}
                </button>
              </div>
            ) : (
              <div className="pl-tgt-callout ok">{t('plan.target.callout.met')}</div>
            )}
            <div className="pl-tgt-rows pl-tgt-vrows">
              <div className="pl-tgt-row">
                <span>
                  {vMeasuresAvail
                    ? t('plan.target.row.balanceTarget')
                    : t('plan.target.row.amountToAssign')}
                </span>
                <b>{fMoney(vMonthlyTarget)}</b>
              </div>
              <div className="pl-tgt-row">
                <span>
                  {vMeasuresAvail
                    ? t('plan.target.row.availableSoFar')
                    : t('plan.target.row.assignedSoFar')}
                </span>
                <b>{fMoney(vFunded)}</b>
              </div>
              <div className="pl-tgt-divider" />
              <div className="pl-tgt-row">
                <span>{t('plan.target.row.toGo')}</span>
                <b>{fMoney(vToGo)}</b>
              </div>
            </div>
            <Button variant="secondary" size="dense" className="pl-tgt-editbtn" onClick={onEdit}>
              {t('plan.target.edit')}
            </Button>
            <div className="pl-tgt-snooze">
              <Switch
                dense
                checked={snoozed}
                onChange={(e) => {
                  const next = e.target.checked
                  setSnoozed(next)
                  if (onSnooze) onSnooze(next)
                  else
                    onFund(
                      next
                        ? t('plan.target.snoozed', { label: cat.label })
                        : t('plan.target.unsnoozed', { label: cat.label }),
                    )
                }}
                aria-label={t('plan.target.snoozeAria')}
              />
              <span>{t('plan.target.snooze')}</span>
            </div>
          </div>
        )}
      </TgtCard>
      <TgtCard title={t('plan.target.autoAssign')} icon={BOLT}>
        <div className="pl-tgt-auto-list pl-budget-rail-pills">
          {autoRows.map((r, i) =>
            r[0] === '__div' ? (
              <div key={i} className="pl-budget-rail-group-gap" />
            ) : (
              <button
                key={i}
                className={
                  'pl-menu-item pl-budget-rail-pill' + (r[0].startsWith('Reset ') ? ' danger' : '')
                }
                onClick={() => onMoney(cat.key, r[0], r[1] as number)}
              >
                <span>{t(AUTO_ROW_KEYS[r[0]] ?? r[0])}</span>
                <span className="hint">{fMoney((r[1] as number) || 0)}</span>
              </button>
            ),
          )}
        </div>
      </TgtCard>
    </>
  )
}

// ── Notes section (owner-approved B1) — shown in both view + edit states ───────
export function NotesSection({ note, onSave }: { note: string; onSave: (t: string) => void }) {
  const tr = useT()
  const [v, setV] = useState(note)
  useEffect(() => {
    setV(note)
  }, [note])
  return (
    <TgtCard title={tr('plan.target.notes')}>
      <div className="pl-tgt-notes">
        <textarea
          className="pl-tgt-note-input"
          placeholder={tr('plan.target.notePlaceholder')}
          rows={3}
          value={v}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => {
            if (v !== note) onSave(v)
          }}
        />
      </div>
    </TgtCard>
  )
}

// ── Target editor (the modal wrapping the view + the edit form) ────────────────
const PERIOD: Record<string, string> = {
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
  custom: 'period',
}
const FACTOR: Record<string, number> = { weekly: 52 / 12, monthly: 1, yearly: 1 / 12 }
type Cad = 'weekly' | 'monthly' | 'yearly' | 'custom'
const CADS: [Cad, string][] = [
  ['weekly', 'plan.target.cad.weekly'],
  ['monthly', 'plan.target.cad.monthly'],
  ['yearly', 'plan.target.cad.yearly'],
  ['custom', 'plan.target.cad.custom'],
]

type WantFlavor = 'set_aside' | 'refill' | 'balance'
interface WantOpt {
  key: WantFlavor
  title: string
  use: string
  desc: string
}

// ── "I want to" selector (YNAB-style dropdown) — the three honest funding flavors:
// Set aside (measure Assigned) / Fill up to (measure Available, refill) / Have a balance of
// (the by_date savings goal). A trigger button + a popover of option cards; the selected one
// carries a violet check. Closes on outside-click / Escape / pick.
function WantToSelect({
  value,
  opts,
  onPick,
}: {
  value: WantFlavor
  opts: WantOpt[]
  onPick: (f: WantFlavor) => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey, true)
    // The popover opens downward inside the scrollable modal body — make sure all three options
    // (esp. "Have a balance of", the lowest) are in view even on a short viewport.
    popRef.current?.scrollIntoView({ block: 'nearest' })
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])
  const current = opts.find((o) => o.key === value) ?? opts[0]!
  return (
    <div className="pl-tgt-want-sel" ref={ref}>
      <button
        type="button"
        className="pl-tgt-want-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="pl-tgt-want-cur">{current.title}</span>
        <span className="pl-sel-caret">
          <Chevron dir="down" size={14} />
        </span>
      </button>
      {open && (
        <div className="pl-tgt-want-pop" role="listbox" ref={popRef}>
          {opts.map((o) => (
            <button
              key={o.key}
              type="button"
              role="option"
              aria-selected={o.key === value}
              className={'pl-tgt-opt pl-tgt-wantopt' + (o.key === value ? ' on' : '')}
              onClick={() => {
                onPick(o.key)
                setOpen(false)
              }}
            >
              <span className="pl-tgt-wantopt-check" aria-hidden="true">
                {o.key === value && (
                  <svg viewBox="0 0 20 20" width="18" height="18">
                    <circle cx="10" cy="10" r="9" fill="var(--ink)" />
                    <path
                      d="M6 10.5l2.5 2.5L14 7.5"
                      fill="none"
                      stroke="var(--bg)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </span>
              <span className="pl-tgt-opt-body">
                <span
                  className={
                    'pl-tgt-opt-title' + (o.key === value ? ' pl-tgt-wantopt-title--on' : '')
                  }
                >
                  {o.title}
                </span>
                <span className="pl-tgt-opt-desc">
                  {t('plan.target.want.useFor', { use: o.use })}
                </span>
                <span className="pl-tgt-opt-desc">{o.desc}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function TargetEditor({
  cat,
  onCancel,
  onSave,
  onRemove,
  onFund,
  onMoney,
  onSnooze,
  initialMode,
  note,
  onSaveNote,
  inline,
}: {
  cat: LocalCat
  onCancel: () => void
  onSave: (t: {
    target: number
    tamt: number
    tt: string
    cad: string
    due: string
    rep: boolean
    every: number
    everyUnit: string
    dueWeekday?: number
    dueDay?: number
    yDue?: string
  }) => void
  onRemove: () => void
  onFund: (msg: string) => void
  onMoney: (key: string, kind: string, amount?: number) => void
  onSnooze?: (snooze: boolean) => void
  initialMode?: string
  note: string
  onSaveNote: (t: string) => void
  /** Desktop rail (issue #3, feat/budget-summary-rail follow-up): render the SAME form content
   *  inside a plain `ui/Panel` in `.pl-budget-rail`, replacing Summary/Auto-assign while open,
   *  instead of the floating `PlanningModal` overlay every other caller/viewport still gets.
   *  Default (unset) is today's unchanged modal behavior. */
  inline?: boolean
}) {
  const t = useT()
  const [tt, setTt] = useState(cat.tt || 'set_aside')
  const [cad, setCad] = useState(cat.cad || 'monthly')
  const [amount, setAmount] = useState(
    cat.tamt != null ? String(cat.tamt) : cat.target ? String(cat.target) : '',
  )
  const [due, setDue] = useState(cat.due || `${new Date().getFullYear()}-12-31`)
  const [repeat, setRepeat] = useState(!!cat.rep)
  const [every, setEvery] = useState(String(cat.every || 3))
  const [everyUnit, setEveryUnit] = useState(cat.everyUnit || 'month')
  // Target deadlines (handoff delta #13) — one state per cadence, seeded from the server echo
  // when present, else the server's OWN unset-default (Monday / last day — matches
  // targetSubtitle's view-mode default, FEB-04) so the editor never DISAGREES with the
  // read-only view for a legacy target. `dowTouched`/`domTouched` track whether the user
  // actually interacted with the control THIS session — a save must not stamp a due day the
  // user never chose (resolveDueWeekdayForSave/resolveDueDayForSave gate on it).
  const [dow, setDow] = useState(cat.dueWeekday != null ? WEEKDAYS[cat.dueWeekday]! : 'Monday')
  const [dom, setDom] = useState(
    cat.dueDay != null ? (cat.dueDay === -1 ? 'last' : String(cat.dueDay)) : 'last',
  )
  const [dowTouched, setDowTouched] = useState(false)
  const [domTouched, setDomTouched] = useState(false)
  const [yDue, setYDue] = useState(
    cat.cad === 'yearly' && cat.due ? cat.due : `${new Date().getFullYear()}-12-31`,
  )
  // View first even with no target: the Target card offers "Create target" instead of opening
  // straight into a draft form.
  const [mode, setMode] = useState(initialMode || 'view')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (mode === 'edit' && inputRef.current) inputRef.current.focus()
  }, [mode])

  const amt = parseFloat(amount) || 0
  const refill = tt === 'refill'
  const balance = tt === 'balance'
  // 'refill'/'balance' measure the Available balance; 'set_aside' measures contributions
  // (Assigned) — including a Custom "set aside by [date]" goal, which the server measures by
  // cumulative contributions (spending-immune), so the preview stays "Assigned"-framed here.
  const measuresAvail = refill || balance
  // A dated set-aside goal shows CUMULATIVE contributions ("Assigned so far"), not just this
  // month's — mirrors the server's assigned_to_date.
  const setAsideDated = tt === 'set_aside' && cad === 'custom'
  const contributed = cat.assignedToDate ?? cat.assigned
  const BASE = new Date() // live "today" — drives months-until math for by-date targets
  const dueD = new Date(due)
  const monthsUntil = Math.max(1, Math.round((dueD.getTime() - BASE.getTime()) / 2629800000))
  const everyN = Math.max(1, parseInt(every, 10) || 1)
  const periodMonths = repeat ? everyN * (everyUnit === 'year' ? 12 : 1) : monthsUntil
  const factor = cad === 'custom' ? 1 / periodMonths : (FACTOR[cad] ?? 1)
  // 'refill' tops up to the flat amount each period; 'set_aside'/'balance' spread the amount
  // across the period (factor = 1/months for a by-date goal) as the this-month contribution.
  const monthlyTarget = refill ? amt : amt * factor
  const fundedSoFar = measuresAvail
    ? cat.available - cat.activity
    : setAsideDated
      ? contributed
      : cat.assigned
  const toGo = Math.max(0, monthlyTarget - fundedSoFar)
  // 'balance' savings goal is never "over target"; only a refill cap can be exceeded.
  const overBy = refill ? Math.max(0, cat.available - amt) : 0
  const pct =
    monthlyTarget > 0 ? Math.min(100, Math.max(0, (fundedSoFar / monthlyTarget) * 100)) : 0
  const ringColor =
    cat.available < -0.005
      ? 'var(--bad)'
      : toGo > 0.005
        ? 'var(--warn)'
        : overBy > 0.005
          ? '#5aa9f0'
          : 'var(--good)'
  function resetDraft() {
    setTt(cat.tt || 'set_aside')
    setCad(cat.cad || 'monthly')
    setAmount(cat.tamt != null ? String(cat.tamt) : cat.target ? String(cat.target) : '')
    setDue(cat.due || `${new Date().getFullYear()}-12-31`)
    setRepeat(!!cat.rep)
    setEvery(String(cat.every || 3))
    setEveryUnit(cat.everyUnit || 'month')
    setDow(cat.dueWeekday != null ? WEEKDAYS[cat.dueWeekday]! : 'Monday')
    setDom(cat.dueDay != null ? (cat.dueDay === -1 ? 'last' : String(cat.dueDay)) : 'last')
    setYDue(cat.cad === 'yearly' && cat.due ? cat.due : `${new Date().getFullYear()}-12-31`)
    setDowTouched(false)
    setDomTouched(false)
  }

  // ── Cadence ↔ flavor rules (owner 2026-07-10) ─────────────────────────────
  // "Have a balance of $X by [date]" (the by_date savings goal) is inherently DATED, so it is
  // offered ONLY under the Custom cadence. Weekly/Monthly/Yearly are recurring and expose just
  // Set aside vs Fill up to. Leaving Custom for a recurring cadence therefore drops a stray
  // 'balance' flavor back to Set aside.
  function pickCadence(k: Cad) {
    setCad(k)
    if (k !== 'custom' && tt === 'balance') setTt('set_aside')
  }
  function pickFlavor(f: 'set_aside' | 'refill' | 'balance') {
    setTt(f)
  }

  const ALL_WANT_OPTS: WantOpt[] = [
    {
      key: 'set_aside',
      title: t('plan.target.title.setAside', { amount: fMoney(amt) }),
      use: t('plan.target.want.setAside.use'),
      desc: t('plan.target.want.setAside.desc', { amount: fMoney(amt) }),
    },
    {
      key: 'refill',
      title: t('plan.target.title.fill', { amount: fMoney(amt) }),
      use: t('plan.target.want.refill.use'),
      desc: t('plan.target.want.refill.desc', { amount: fMoney(amt) }),
    },
    {
      key: 'balance',
      title: t('plan.target.title.balance', { amount: fMoney(amt) }),
      use: t('plan.target.want.balance.use'),
      desc: t('plan.target.want.balance.desc'),
    },
  ]
  // Only the dated Custom cadence offers "Have a balance of"; recurring cadences show two.
  const WANT_OPTS =
    cad === 'custom' ? ALL_WANT_OPTS : ALL_WANT_OPTS.filter((o) => o.key !== 'balance')

  const foot = mode === 'edit' && (
    <div className="pl-modal-foot pl-tgt-foot">
      {cat.target ? (
        <Button variant="danger" size="dense" onClick={onRemove}>
          {t('plan.target.delete')}
        </Button>
      ) : (
        <span />
      )}
      <span className="pl-tgt-foot-r">
        <Button
          variant="secondary"
          size="dense"
          onClick={() => {
            resetDraft()
            setMode('view')
          }}
        >
          {t('plan.target.cancel')}
        </Button>
        <Button
          variant="primary"
          size="dense"
          disabled={amt <= 0}
          onClick={() =>
            onSave({
              target: monthlyTarget,
              tamt: amt,
              tt,
              cad,
              due,
              rep: repeat,
              every: everyN,
              everyUnit,
              dueWeekday: resolveDueWeekdayForSave(cad, dow, dowTouched, cat.dueWeekday),
              dueDay: resolveDueDayForSave(cad, dom, domTouched, cat.dueDay),
              yDue: cad === 'yearly' ? yDue : undefined,
            })
          }
        >
          {t('plan.target.save')}
        </Button>
      </span>
    </div>
  )
  // The form itself — identical in both presentations. Only the chrome AROUND it (floating
  // `PlanningModal` vs. a plain `Panel` swapped into the rail) differs by `inline`.
  const body = (
    <div className="pl-modal-body">
      {mode === 'view' ? (
        <TargetView
          cat={cat}
          onEdit={() => setMode('edit')}
          onFund={onFund}
          onMoney={onMoney}
          onSnooze={onSnooze}
        />
      ) : (
        <>
          <BalanceCard cat={cat} />
          <TgtCard title={t('plan.target.card')}>
            <div className="pl-tgt-grid">
              <label className="pl-modal-label">{t('plan.target.form.cadence')}</label>
              <div className="pl-seg pl-tgt-cad">
                {CADS.map(([k, lblKey]) => (
                  <button key={k} className={cad === k ? 'on' : ''} onClick={() => pickCadence(k)}>
                    {t(lblKey)}
                  </button>
                ))}
              </div>
              <label className="pl-modal-label">{t('plan.target.form.iNeed')}</label>
              <div className="pl-tgt-amt">
                <span className="pl-tgt-cur">{getCurrencySymbol()}</span>
                <input
                  ref={inputRef}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                />
                <span className="pl-tgt-per">
                  {cad === 'custom'
                    ? t('plan.target.form.total')
                    : t('plan.target.form.per', {
                        period: t(`plan.target.cadWord.${PERIOD[cad] ?? 'period'}`),
                      })}
                </span>
              </div>
              {cad === 'weekly' && (
                <>
                  <label className="pl-modal-label">{t('plan.target.form.every')}</label>
                  <div className="pl-selwrap pl-tgt-selwrap">
                    <select
                      className="pl-sel"
                      value={dow}
                      onChange={(e) => {
                        setDow(e.target.value)
                        setDowTouched(true)
                      }}
                    >
                      {WEEKDAYS.map((d) => (
                        <option key={d} value={d}>
                          {weekdayLabel(t, d)}
                        </option>
                      ))}
                    </select>
                    <span className="pl-sel-caret">
                      <Chevron dir="down" size={13} />
                    </span>
                  </div>
                </>
              )}
              {cad === 'monthly' && (
                <>
                  <label className="pl-modal-label">{t('plan.target.form.by')}</label>
                  <div className="pl-selwrap pl-tgt-selwrap">
                    <select
                      className="pl-sel"
                      value={dom}
                      onChange={(e) => {
                        setDom(e.target.value)
                        setDomTouched(true)
                      }}
                    >
                      <option value="last">{t('plan.target.form.lastDay')}</option>
                      {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {t('plan.target.form.dayOption', { day: ordinalLabel(t, d) })}
                        </option>
                      ))}
                    </select>
                    <span className="pl-sel-caret">
                      <Chevron dir="down" size={13} />
                    </span>
                  </div>
                </>
              )}
              {cad === 'yearly' && (
                <>
                  <label className="pl-modal-label">{t('plan.target.form.by')}</label>
                  <DateField
                    unstyled
                    className="pl-tgt-date"
                    value={yDue}
                    onChange={(e) => setYDue(e.target.value)}
                  />
                </>
              )}
              {cad === 'custom' && (
                <>
                  <label className="pl-modal-label">{t('plan.target.form.dueBy')}</label>
                  <DateField
                    unstyled
                    className="pl-tgt-date"
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                  />
                  <label className="pl-modal-label">{t('plan.target.form.repeat')}</label>
                  <div className="pl-tgt-repeat">
                    <Switch
                      dense
                      checked={repeat}
                      onChange={(e) => setRepeat(e.target.checked)}
                      aria-label={t('plan.target.form.repeatAria')}
                    />
                    {repeat && (
                      <span className="pl-tgt-every-wrap">
                        {t('plan.target.form.everyLower')}
                        <input
                          type="number"
                          className="pl-tgt-every"
                          min="1"
                          step="1"
                          value={every}
                          onChange={(e) => setEvery(e.target.value)}
                        />
                        <span className="pl-tgt-unitwrap">
                          <select
                            className="pl-tgt-unit"
                            value={everyUnit}
                            onChange={(e) => setEveryUnit(e.target.value)}
                          >
                            <option value="month">
                              {everyN > 1
                                ? t('plan.target.form.months')
                                : t('plan.target.form.month')}
                            </option>
                            <option value="year">
                              {everyN > 1
                                ? t('plan.target.form.years')
                                : t('plan.target.form.year')}
                            </option>
                          </select>
                          <span className="pl-sel-caret">
                            <Chevron dir="down" size={13} />
                          </span>
                        </span>
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="pl-modal-label pl-tgt-want">{t('plan.target.form.iWantTo')}</div>
            <WantToSelect value={tt} opts={WANT_OPTS} onPick={pickFlavor} />
            {amt > 0 && (
              <div className="pl-tgt-progress">
                <Meter
                  variant="ring"
                  size="sm"
                  value={pct}
                  color={ringColor}
                  ariaLabel={t('plan.target.progress', { pct: Math.round(pct) })}
                />
                <div className="pl-tgt-rows">
                  <div className="pl-tgt-row">
                    <span>
                      {measuresAvail
                        ? t('plan.target.row.balanceTarget')
                        : t('plan.target.row.toAssign')}
                    </span>
                    <b>{fMoney(monthlyTarget)}</b>
                  </div>
                  <div className="pl-tgt-row">
                    <span>
                      {measuresAvail
                        ? t('plan.target.row.availableSoFar')
                        : t('plan.target.row.assignedSoFar')}
                    </span>
                    <b>{fMoney(fundedSoFar)}</b>
                  </div>
                  <div className="pl-tgt-row">
                    <span>{t('plan.target.row.toGo')}</span>
                    <b>{fMoney(toGo)}</b>
                  </div>
                  {cat.available < -0.005 ? (
                    <div className="pl-tgt-note bad">
                      {t('plan.target.note.overspent', { amount: fMoney(-cat.available) })}
                    </div>
                  ) : toGo > 0.005 ? (
                    <div className="pl-tgt-note warn">
                      {t('plan.target.note.moreNeeded', { amount: fMoney(toGo) })}
                    </div>
                  ) : overBy > 0.005 ? (
                    <div className="pl-tgt-note over">
                      {t('plan.target.note.over', { amount: fMoney(overBy) })}
                    </div>
                  ) : (
                    <div className="pl-tgt-note ok">{t('plan.target.note.funded')}</div>
                  )}
                </div>
              </div>
            )}
            {inline && foot}
          </TgtCard>
        </>
      )}
      <NotesSection note={note} onSave={onSaveNote} />
    </div>
  )

  if (inline) {
    return (
      <div className="pl-budget-rail-target">
        <div className="pl-tgt-rail-head">
          <span className="pl-tgt-rail-title">
            <ColorIcon icon="envelope" color={cat.color} />
            <span className="pl-tgt-rail-name">{cat.label}</span>
          </span>
          <Button variant="secondary" size="dense" onClick={onCancel}>
            <Arrow dir="left" size={12} /> {t('plan.target.back')}
          </Button>
        </div>
        {body}
      </div>
    )
  }

  return (
    <PlanningModal
      onClose={onCancel}
      label={t('plan.target.modalLabel', { label: cat.label })}
      className="pl-tgt-modal"
    >
      <div className="pl-modal-head">
        <h3>
          <span className="pl-cdot" style={{ background: cat.color, marginRight: 8 }} />
          {t('plan.target.modalTitle', { label: cat.label })}
        </h3>
        <button className="pl-modal-x" onClick={onCancel} aria-label={t('plan.target.close')}>
          <X size={16} />
        </button>
      </div>
      {body}
      {foot}
    </PlanningModal>
  )
}
