// The sort icon in the net worth header: how accounts are sorted, whether an institution's
// accounts fold into one row, and the way into Reorder. A popover on the desktop, the app's
// bottom sheet on a phone.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BottomSheet } from '../../ui/BottomSheet'
import { Switch } from '../../ui/Switch'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { useT } from '../../../i18n'
import { ArrowUpDown, Check, GripVertical } from '../../../ui/icons'
import type { AccountSort } from './accountArrangement'
import type { ArrangementState } from './useAccountArrangement'

export interface AccountsSortMenuProps {
  state: ArrangementState
  onReorder: () => void
}

const SORTS: AccountSort[] = ['order', 'name', 'balance']

export function AccountsSortMenu({ state, onReorder }: AccountsSortMenuProps) {
  const t = useT()
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const { arrangement, save } = state
  const labels: Record<AccountSort, string> = {
    order: t('accounts.arrange.myOrder'),
    name: t('accounts.arrange.name'),
    balance: t('accounts.arrange.balance'),
  }
  const hints: Partial<Record<AccountSort, string>> = {
    name: t('accounts.arrange.nameHint'),
    balance: t('accounts.arrange.balanceHint'),
  }
  const close = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }
  const label = t('accounts.arrange.buttonLabel', { sort: labels[arrangement.sort] })

  const content = (
    <div className="acct-sortmenu">
      <div className="acct-sortmenu-h">{t('accounts.arrange.sortBy')}</div>
      <div role="radiogroup" aria-label={t('accounts.arrange.sortBy')}>
        {SORTS.map((sort) => (
          <button
            key={sort}
            type="button"
            role="radio"
            aria-checked={arrangement.sort === sort}
            className="acct-sortmenu-item"
            onClick={() => {
              close()
              if (arrangement.sort !== sort) void save({ sort })
            }}
          >
            <span className="acct-sortmenu-ico">
              {arrangement.sort === sort && <Check size={15} aria-hidden="true" />}
            </span>
            {labels[sort]}
            {hints[sort] && <span className="acct-sortmenu-hint">{hints[sort]}</span>}
          </button>
        ))}
      </div>
      <Switch
        className="acct-sortmenu-item acct-sortmenu-item--split acct-sortmenu-switch"
        label={t('accounts.arrange.groupByInstitution')}
        checked={arrangement.group_by_institution}
        onChange={(event) => void save({ group_by_institution: event.target.checked })}
      />
      <button
        type="button"
        className="acct-sortmenu-item acct-sortmenu-item--split"
        onClick={() => {
          setOpen(false)
          onReorder()
        }}
      >
        <span className="acct-sortmenu-ico">
          <GripVertical size={15} aria-hidden="true" />
        </span>
        {t('accounts.arrange.reorder')}
      </button>
    </div>
  )

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="acct-sort-btn"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ArrowUpDown size={14} aria-hidden="true" />
      </button>
      {open && isMobile && (
        <BottomSheet title={t('accounts.arrange.title')} onClose={close}>
          {content}
        </BottomSheet>
      )}
      {open && !isMobile && (
        <SortPopover trigger={triggerRef} onClose={close} label={t('accounts.arrange.title')}>
          {content}
        </SortPopover>
      )}
    </>
  )
}

function SortPopover({
  trigger,
  label,
  onClose,
  children,
}: {
  trigger: React.RefObject<HTMLButtonElement | null>
  label: string
  onClose: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useLayoutEffect(() => {
    const anchor = trigger.current?.getBoundingClientRect()
    const box = ref.current?.getBoundingClientRect()
    if (!anchor || !box) return
    const below = anchor.bottom + box.height + 8 <= window.innerHeight
    setPosition({
      top: below ? anchor.bottom + 4 : Math.max(8, anchor.top - box.height - 4),
      // Its right edge on the icon's, so it opens over the sidebar it changes.
      left: Math.max(8, anchor.right - box.width),
    })
  }, [trigger])
  // Once it is placed: an element still hidden for measuring can not take focus.
  useLayoutEffect(() => {
    if (position) ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [position])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (ref.current?.contains(target) || trigger.current?.contains(target)) return
      onCloseRef.current()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [trigger])

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      data-portal-layer
      className="kebab-menu kebab-menu--portal"
      style={position ?? { top: 0, left: 0, visibility: 'hidden' }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          // Only the popover closes, not the hover panel it may have been opened from.
          event.stopPropagation()
          onClose()
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          const items = [...(ref.current?.querySelectorAll<HTMLElement>('button, input') ?? [])]
          const step = event.key === 'ArrowDown' ? 1 : -1
          const at = items.indexOf(document.activeElement as HTMLElement)
          items[(at + step + items.length) % items.length]?.focus()
        }
      }}
    >
      {children}
    </div>,
    document.body,
  )
}
