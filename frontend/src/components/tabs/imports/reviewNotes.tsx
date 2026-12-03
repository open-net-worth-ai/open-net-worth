import { type ReactNode, useState } from 'react'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { useT, type TFunction } from '../../../i18n'
import { Button, Cluster } from '../../ui'
import type { BudgetAppInfo } from '../automations/datasync/budgetApps'
import { planNoun } from './planWord'
import type { Preview, PreviewCategory } from './runs'

// What the import does to this book beyond adding the plan — each one sentence, only when true.
// An app that settles types shows more of them, so its informational lines fold after the first
// few; what stops the import is never folded.

const SHOWN_NOTES = 3
const MANY_ASKS = 3

const NAMES_SHOWN = 3

const PRUNE_KEY = {
  category: 'imports.notes.pruneCategories',
  group: 'imports.notes.pruneGroups',
  item: 'imports.notes.pruneItems',
} as const

// The app's name with its article ("a YNAB"), as each language says it before "category".
const A_NAME: Record<string, string> = {
  ynab: 'imports.notes.aName.ynab',
  actual_budget: 'imports.notes.aName.actual',
}

function pruneNote(t: TFunction, app: BudgetAppInfo, p: Preview) {
  const { categories, groups } = p.prune
  const names = [...categories, ...groups]
  const n = names.length
  const kind = groups.length === 0 ? 'category' : categories.length === 0 ? 'group' : 'item'
  const listed = names.slice(0, NAMES_SHOWN).join(', ')
  const rest = n - NAMES_SHOWN
  const list = rest > 0 ? t('imports.notes.listMore', { listed, rest }) : listed
  const aName = A_NAME[app.key] ? t(A_NAME[app.key]!) : app.aName
  return t(PRUNE_KEY[kind], { count: n, name: app.name, aName, list })
}

/** The unused starter categories: what the import does with them, and the button that changes it. */
export function StarterLine({
  app,
  preview: p,
  disabled,
  onChange,
}: {
  app: BudgetAppInfo
  preview: Preview
  disabled: boolean
  onChange: (keep: boolean) => void
}) {
  const t = useT()
  if (!hasStarterLine(p)) return null
  return (
    <li className="ynr-note">
      <Cluster justify="between" gap="--space-3">
        <span>
          {p.keep_starters
            ? t('imports.notes.startersStay', { name: app.name })
            : pruneNote(t, app, p)}
        </span>
        <Button
          size="sm"
          variant="secondary"
          className="tap-target"
          disabled={disabled}
          onClick={() => onChange(!p.keep_starters)}
        >
          {p.keep_starters ? t('imports.notes.removeThem') : t('imports.notes.keepThem')}
        </Button>
      </Cluster>
    </li>
  )
}

export function hasStarterLine(p: Preview) {
  return p.prune.categories.length + p.prune.groups.length > 0 || !!p.keep_starters
}

function lines(t: TFunction, app: BudgetAppInfo, p: Preview, asking: PreviewCategory[]) {
  const plan = planNoun(t, app)
  return {
    asks: asking.map((c) => t('imports.notes.asks', { app: app.name, name: c.name })),
    blocked: p.currency_blocked
      ? [
          t('imports.notes.blocked', {
            base: p.base_currency,
            plan,
            currency: p.currency,
          }),
        ]
      : [],
    foreign:
      p.book_state === 'foreign' && !p.currency_blocked
        ? [t('imports.notes.foreign', { name: app.name })]
        : [],
    rerun: p.book_state === 'rerun' ? [t('imports.notes.rerun', { plan })] : [],
    change: p.currency_change
      ? [t('imports.notes.currencyChange', { base: p.base_currency, currency: p.currency })]
      : [],
  }
}

export function Notes({
  app,
  preview: p,
  asking,
  starter,
}: {
  app: BudgetAppInfo
  preview: Preview
  asking: PreviewCategory[]
  /** The starter-categories line, first among the notes once nothing stops the import. */
  starter?: ReactNode
}) {
  const t = useT()
  const l = lines(t, app, p, asking)
  const stops = [...l.asks, ...l.blocked]
  const rest = [...l.foreign, ...l.rerun, ...l.change, ...p.warnings]
  if (stops.length + rest.length === 0 && !starter) return null
  return (
    <ul className="ynr-notes">
      {stops.map((text) => (
        <li key={text} className="ynr-note ynr-note--bad">
          {text}
        </li>
      ))}
      {starter}
      {rest.map((text) => (
        <li key={text} className="ynr-note">
          {text}
        </li>
      ))}
    </ul>
  )
}

export const TYPES_NOTE_ID = 'ynr-types-note'
export const BLOCKED_NOTE_ID = 'ynr-blocked-note'

/** The sentence over a review with types to settle, and the button that settles the suggested. */
function TypesLine(props: {
  app: BudgetAppInfo
  unsettled: number
  suggested: number
  onAccept: () => void
}) {
  const { app, unsettled, suggested } = props
  const t = useT()
  return (
    <li id={TYPES_NOTE_ID} className="ynr-note ynr-note--bad">
      <Cluster justify="between" gap="--space-3">
        <span>
          {t(suggested > 0 ? 'imports.notes.typesSuggested' : 'imports.notes.types', {
            name: app.name,
            count: unsettled,
            suggested,
          })}
        </span>
        {suggested > 0 && (
          <Button size="sm" variant="secondary" className="tap-target" onClick={props.onAccept}>
            {t('imports.notes.accept', { count: suggested })}
          </Button>
        )}
      </Cluster>
    </li>
  )
}

export function SettleNotes({
  app,
  preview: p,
  asking,
  blocked,
  unsettled,
  suggested,
  onAccept,
  starter,
}: {
  app: BudgetAppInfo
  preview: Preview
  asking: PreviewCategory[]
  /** What the server would refuse this import with right now. */
  blocked: string | null
  unsettled: number
  suggested: number
  onAccept: () => void
  /** The starter-categories line: the first note, never folded away. */
  starter?: ReactNode
}) {
  const t = useT()
  const [allShown, setAllShown] = useState(false)
  const l = lines(t, app, p, asking)
  const asks =
    l.asks.length > MANY_ASKS
      ? [t('imports.notes.manyAsks', { n: l.asks.length, name: app.name })]
      : l.asks
  const stops = [...asks, ...l.blocked]
  const notes = [...l.change, ...l.foreign, ...p.warnings, ...l.rerun]
  const first = Math.max((useIsMobile() ? 1 : SHOWN_NOTES) - (starter ? 1 : 0), 0)
  const shown = allShown ? notes : notes.slice(0, first)
  const more = notes.length - first
  if (!blocked && unsettled === 0 && stops.length === 0 && notes.length === 0 && !starter)
    return null
  return (
    <>
      <ul className="ynr-notes">
        {blocked && (
          <li id={BLOCKED_NOTE_ID} className="ynr-note ynr-note--bad">
            {blocked}
          </li>
        )}
        {unsettled > 0 && (
          <TypesLine app={app} unsettled={unsettled} suggested={suggested} onAccept={onAccept} />
        )}
        {stops.map((text) => (
          <li key={text} className="ynr-note ynr-note--bad">
            {text}
          </li>
        ))}
        {starter}
        {shown.map((text) => (
          <li key={text} className="ynr-note">
            {text}
          </li>
        ))}
      </ul>
      {more > 0 && (
        <div>
          <button
            type="button"
            className="a3-linkbtn ynr-more"
            onClick={() => setAllShown(!allShown)}
          >
            {allShown ? t('imports.notes.showFewer') : t('imports.notes.showMore', { count: more })}
          </button>
        </div>
      )}
    </>
  )
}
