// Reorder mode of the Accounts sidebar. Rows move by a handle, never by the row itself: a row
// dragged anywhere else in the app goes to Lucius (EntityRow). Each list is its own drag
// context, so an account can not leave its type, nor an institution's account its institution.

import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent, Modifier } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { DRAG_IGNORE_PROPS } from '../../../hooks/useSheetDragToDismiss'
import { useT } from '../../../i18n'
import { ChevronRight, GripVertical } from '../../../ui/icons'
import { moved, type AccountUnit } from './accountArrangement'
import type { Account, AccountGroup } from './types'

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 })
// The library's spoken text is English only; `ReorderList` announces moves itself.
const silent = () => undefined
const accessibility = {
  announcements: {
    onDragStart: silent,
    onDragOver: silent,
    onDragEnd: silent,
    onDragCancel: silent,
  },
  screenReaderInstructions: { draggable: '' },
}

interface ReorderListProps<T> {
  items: T[]
  idOf: (item: T) => string
  nameOf: (item: T) => string
  onMove: (items: T[]) => void
  /** What follows the handle on the row. */
  row: (item: T) => ReactNode
  /** What opens beneath the row and travels with it. */
  below?: (item: T) => ReactNode
}

function ReorderList<T>({ items, idOf, nameOf, onMove, row, below }: ReorderListProps<T>) {
  const t = useT()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 3 } }))
  const [said, setSaid] = useState('')

  const move = (from: number, to: number) => {
    const next = moved(items, from, to)
    if (next === items) return
    setSaid(
      t('accounts.arrange.movedTo', {
        name: nameOf(items[from]!),
        position: to + 1,
        count: items.length,
      }),
    )
    onMove(next)
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return
    const ids = items.map(idOf)
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      accessibility={accessibility}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={items.map(idOf)} strategy={verticalListSortingStrategy}>
        {items.map((item, index) => (
          <ReorderRow
            key={idOf(item)}
            id={idOf(item)}
            label={t('accounts.arrange.moveHandle', { name: nameOf(item) })}
            onStep={(step) => move(index, index + step)}
            below={below?.(item)}
          >
            {row(item)}
          </ReorderRow>
        ))}
      </SortableContext>
      <span className="sr-only" role="status">
        {said}
      </span>
    </DndContext>
  )
}

function ReorderRow({
  id,
  label,
  onStep,
  below,
  children,
}: {
  id: string
  label: string
  onStep: (step: 1 | -1) => void
  below?: ReactNode
  children: ReactNode
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id })
  const handle = useRef<HTMLButtonElement>(null)
  return (
    <div
      ref={setNodeRef}
      className={'acct-reorder-item' + (isDragging ? ' is-dragging' : '')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div className="acct-reorder-row">
        <button
          ref={handle}
          type="button"
          className="acct-reorder-handle"
          aria-label={label}
          {...DRAG_IGNORE_PROPS}
          {...listeners}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
            event.preventDefault()
            onStep(event.key === 'ArrowUp' ? -1 : 1)
            // The row's node is moved in the list, which drops focus.
            requestAnimationFrame(() => handle.current?.focus())
          }}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
        {children}
      </div>
      {below}
    </div>
  )
}

export interface AccountsReorderProps {
  types: { group: AccountGroup; units: AccountUnit[] }[]
  onMove: (type: string, units: AccountUnit[]) => void
}

export function AccountsReorder({ types, onMove }: AccountsReorderProps) {
  const t = useT()
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const accountRow = (a: Account) => (
    <span className="acct-reorder-id">
      <span className="acct-row-name">
        <span className="acct-venue-nm">{a.name}</span>
      </span>
      {(a.lastFour || a.institution) && (
        <span className="acct-row-sub">
          {[a.lastFour && '•••' + a.lastFour, a.institution].filter(Boolean).join(' · ')}
        </span>
      )}
    </span>
  )

  return (
    <>
      <p className="acct-reorder-note">{t('accounts.arrange.note')}</p>
      {types.map(({ group, units }) => {
        const key = (u: AccountUnit) => `${group.key}:${u.id}`
        return (
          <div className="acct-grp" key={group.key}>
            <div className="acct-grp-h">
              <span>{group.label}</span>
            </div>
            <ReorderList
              items={units}
              idOf={(u) => u.id}
              nameOf={(u) => (u.kind === 'account' ? u.account.name : u.name)}
              onMove={(next) => onMove(group.key, next)}
              row={(u) =>
                u.kind === 'account' ? (
                  accountRow(u.account)
                ) : (
                  <button
                    type="button"
                    className="acct-reorder-venue"
                    aria-expanded={!!opened[key(u)]}
                    onClick={() => setOpened((v) => ({ ...v, [key(u)]: !v[key(u)] }))}
                  >
                    <span className="acct-row-name">
                      <span className="acct-venue-nm">{u.name}</span>
                    </span>
                    <span className="acct-venue-sub">
                      {t('accounts.sidebar.accountCount', { count: u.accounts.length })}
                    </span>
                    <span className={'acct-venue-caret' + (opened[key(u)] ? ' open' : '')}>
                      <ChevronRight size="1em" aria-hidden="true" />
                    </span>
                  </button>
                )
              }
              below={(u) =>
                u.kind === 'institution' && opened[key(u)] ? (
                  <div className="acct-venue-kids">
                    <ReorderList
                      items={u.accounts}
                      idOf={(a) => a.id}
                      nameOf={(a) => a.name}
                      onMove={(accounts) =>
                        onMove(
                          group.key,
                          units.map((x) => (x === u ? { ...u, accounts } : x)),
                        )
                      }
                      row={accountRow}
                    />
                  </div>
                ) : null
              }
            />
          </div>
        )
      })}
    </>
  )
}
