/**
 * columns.tsx — Register column-visibility model + the "Display" toolbar picker (columns, and
 * whether hidden transactions are listed).
 *
 * Mirrors the width-persistence pattern in Register.tsx (localStorage `acctColW_v1`):
 * here `acctColVis_v1` stores the HIDDEN set (an array of column keys), so a column
 * added later defaults VISIBLE (absence = shown). A column marked `defaultHidden` (Tags)
 * is the opposite: hidden unless its key is in `acctColShow_v1`, the set the user turned
 * on. The `hidden` this module hands out is the effective set, so the Register only ever
 * reads one. cb/clr/amount are structural and can never be hidden — they never enter either set. The picker renders adjacent to the
 * date-range + Add-transaction controls (see SearchFilter.tsx `Filters`).
 */

import { useState, useRef, useEffect } from 'react'
import { REG_COLS, type RegCol } from './Register'
import { AdvCheck } from './pickers'
import { SlidersHorizontal } from '../../../ui/icons'
import { useT } from '../../../i18n'

export const REG_VIS_KEY = 'acctColVis_v1'
export const REG_SHOW_KEY = 'acctColShow_v1'

// Always-visible, never offered in the picker (structural: the select box, the cleared
// toggle, and the amount are the register's spine).
export const FIXED_COL_KEYS = new Set(['cb', 'clr', 'amount'])

/** The columns a user may toggle — everything but the fixed spine, and `account`
 *  only in the all-accounts view (it's `accountOnly`). REG_COLS order preserved. */
export function toggleableCols(showAccount: boolean): RegCol[] {
  return REG_COLS.filter((c) => !FIXED_COL_KEYS.has(c.key) && (!c.accountOnly || showAccount))
}

const DEFAULT_HIDDEN = new Set(REG_COLS.filter((c) => c.defaultHidden).map((c) => c.key))

function loadKeySet(storageKey: string, allowed: (k: string) => boolean): Set<string> {
  try {
    const arr = JSON.parse(localStorage.getItem(storageKey) || '[]')
    // Defensive: ignore non-strings and any key that doesn't belong in this set.
    return new Set(Array.isArray(arr) ? arr.filter((k) => typeof k === 'string' && allowed(k)) : [])
  } catch {
    return new Set()
  }
}

function saveKeySet(storageKey: string, keys: Set<string>) {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...keys]))
  } catch {
    /* localStorage unavailable (private mode / quota) — visibility just isn't persisted. */
  }
}

/** The effective hidden set: the columns the user hid, plus every default-hidden column they
 *  have not turned on. */
export function loadHiddenCols(): Set<string> {
  const hidden = loadKeySet(REG_VIS_KEY, (k) => !FIXED_COL_KEYS.has(k) && !DEFAULT_HIDDEN.has(k))
  const shown = loadKeySet(REG_SHOW_KEY, (k) => DEFAULT_HIDDEN.has(k))
  for (const k of DEFAULT_HIDDEN) if (!shown.has(k)) hidden.add(k)
  return hidden
}

function saveHiddenCols(hidden: Set<string>) {
  saveKeySet(REG_VIS_KEY, new Set([...hidden].filter((k) => !DEFAULT_HIDDEN.has(k))))
  saveKeySet(REG_SHOW_KEY, new Set([...DEFAULT_HIDDEN].filter((k) => !hidden.has(k))))
}

/** True when `hidden` is exactly the out-of-the-box set (counting only `keys` on offer). */
export function isDefaultHidden(hidden: Set<string>, keys: string[]): boolean {
  return keys.every((k) => hidden.has(k) === DEFAULT_HIDDEN.has(k))
}

export interface ColumnVisibility {
  hidden: Set<string>
  toggle: (key: string) => void
  reset: () => void
}

/** Owns the hidden-set + its persistence. Called once by AccountsTab; `hidden` flows to
 *  the Register (which filters `cols`), `toggle`/`reset` to the ColumnsPicker. */
export function useColumnVisibility(): ColumnVisibility {
  const [hidden, setHidden] = useState<Set<string>>(loadHiddenCols)
  const toggle = (key: string) =>
    setHidden((prev) => {
      if (FIXED_COL_KEYS.has(key)) return prev // structural columns can't be hidden
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      saveHiddenCols(next)
      return next
    })
  const reset = () =>
    setHidden(() => {
      const next = new Set(DEFAULT_HIDDEN)
      saveHiddenCols(next)
      return next
    })
  return { hidden, toggle, reset }
}

// ── ColumnsPicker ──────────────────────────────────────────────────────────

export interface ColumnsPickerProps {
  showAccount: boolean
  hidden: Set<string>
  onToggle: (key: string) => void
  onReset: () => void
  /** Rows: list hidden transactions too (dimmed). Omitted, the Rows section isn't offered. */
  showHidden?: boolean
  onToggleShowHidden?: () => void
}

export function ColumnsPicker({
  showAccount,
  hidden,
  onToggle,
  onReset,
  showHidden = false,
  onToggleShowHidden,
}: ColumnsPickerProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  })
  const cols = toggleableCols(showAccount)
  // Only columns currently on offer count — a key persisted from the all-accounts view (e.g. a
  // hidden `account`) shouldn't light up the button while a single account is open.
  const isDefault =
    isDefaultHidden(
      hidden,
      cols.map((c) => c.key),
    ) && !showHidden
  // Back to defaults: the default columns, hidden rows left out. Not "Show all" — beside "Show hidden
  // transactions" that read as if it would list the hidden rows too.
  const reset = () => {
    onReset()
    if (showHidden) onToggleShowHidden?.()
  }
  return (
    <div className="acct-advwrap" ref={ref}>
      <button
        className={'acct-advbtn acct-colbtn' + (isDefault ? '' : ' on')}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t('accounts.columns.displayOptions')}
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
        <span className="acct-viewlbl">{t('accounts.columns.display')}</span>
      </button>
      {open && (
        <div
          className="acct-advpop acct-colpop"
          role="dialog"
          aria-label={t('accounts.columns.displayOptions')}
        >
          <div className="acct-advbody">
            <div className="acct-advgroup">
              <div className="acct-advsec">{t('accounts.columns.columns')}</div>
              {cols.map((c) => (
                <AdvCheck key={c.key} checked={!hidden.has(c.key)} onChange={() => onToggle(c.key)}>
                  {c.labelKey ? t(c.labelKey) : c.key}
                </AdvCheck>
              ))}
            </div>
            {onToggleShowHidden && (
              <div className="acct-advgroup">
                <div className="acct-advsec">{t('accounts.columns.rows')}</div>
                <AdvCheck checked={showHidden} onChange={onToggleShowHidden}>
                  {t('accounts.columns.showHidden')}
                </AdvCheck>
              </div>
            )}
          </div>
          <div className="acct-advfoot">
            <button className="acct-advclear" onClick={reset} disabled={isDefault}>
              {t('accounts.columns.reset')}
            </button>
            <button className="acct-advdone" onClick={() => setOpen(false)}>
              {t('accounts.columns.done')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
