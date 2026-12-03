// The app's own dropdown for the Rule editor, in place of the browser's <select> list. A long
// list (categories, payees, accounts) is chips plus a search box: a single choice shows as one
// chip and lets go of focus once made; `multiple` keeps the list open to add more, each a chip
// with ×. A short list (all / any, an operator) is a plain button.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Plus, X } from '../../../ui/icons'
import { Tag } from '../../ui'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { scrollHiIntoView, useAnchoredFixed } from '../accounts/pickers'
import { ComboSheet } from './ComboSheet'
import { useT } from '../../../i18n'

const SEARCH_FROM = 10

type Option = readonly [string, string]

export function ComboSelect({
  id,
  value,
  options,
  placeholder,
  needed,
  multiple,
  colors,
  title,
  onChange,
  onChangeMany,
  onCreate,
}: {
  id: string
  /** One id, or every chosen id when `multiple`. */
  value: string | string[]
  options: ReadonlyArray<Option>
  placeholder?: string
  needed?: boolean
  multiple?: boolean
  /** id → colour: a chip in that colour (the ledger's category pill), and a dot in the list. */
  colors?: Record<string, string>
  /** The phone sheet's heading; else the field's label, else the placeholder. */
  title?: string
  onChange?: (value: string) => void
  /** With `multiple`: every chosen id, in the order picked. */
  onChangeMany?: (values: string[]) => void
  /** Offer "Create “…”" for a typed name nothing matches; resolves to the new id. */
  onCreate?: (name: string) => Promise<string | null>
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const ref = useRef<HTMLDivElement | null>(null)
  const popRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  // A name made here shows at once, before the list it came from is fetched again.
  const [made, setMade] = useState<Option[]>([])
  const [error, setError] = useState<string | null>(null)
  const all = [...options, ...made.filter(([key]) => !options.some(([k]) => k === key))]
  const chosen = (Array.isArray(value) ? value : value ? [value] : []).filter(Boolean)
  const searchable = Boolean(multiple || onCreate) || all.length >= SEARCH_FROM
  const ql = q.trim().toLowerCase()
  const items = all.filter(
    ([key, label]) => label.toLowerCase().includes(ql) && !(multiple && chosen.includes(key)),
  )
  const canCreate =
    Boolean(onCreate) && ql !== '' && !all.some(([, label]) => label.toLowerCase() === ql)
  const labelOf = (key: string) => all.find(([k]) => k === key)?.[1] ?? key
  const fx = useAnchoredFixed(open, ref as React.RefObject<HTMLElement>, 280)
  // On a phone the list is a bottom sheet, and the field never raises the keyboard itself.
  const isMobile = useIsMobile()
  const emit = (next: string[]) => (multiple ? onChangeMany?.(next) : onChange?.(next[0] ?? ''))

  useEffect(() => {
    // The phone sheet is portaled outside the field and closes itself.
    if (!open || isMobile) return
    const onDoc = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close()
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, isMobile])
  useEffect(() => {
    if (open) scrollHiIntoView(popRef.current)
  }, [hi, open])

  function close() {
    setOpen(false)
    setQ('')
  }
  function openAt() {
    setOpen(true)
    setHi(0)
  }
  function choose(key: string) {
    if (multiple) {
      emit([...chosen, key])
      setQ('')
      setHi(0)
      return // the list stays open, and focus stays in the box, to add another
    }
    emit([key])
    close()
    inputRef.current?.blur() // a single choice is done once made
  }
  async function create(typed?: string) {
    const name = (typed ?? q).trim()
    setError(null)
    try {
      const created = await onCreate?.(name)
      if (!created) return
      // A value that is just the name normalized (a tag's slug) is shown as stored.
      const shown = created.toLowerCase() === name.toLowerCase() ? created : name
      setMade((current) => [...current, [created, shown] as const])
      choose(created)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('automations.combo.createFailed'))
    }
  }
  function onKey(event: KeyboardEvent) {
    if (!open) {
      if (['ArrowDown', 'Enter'].includes(event.key) || (!searchable && event.key === ' ')) {
        event.preventDefault()
        openAt()
      }
      if (searchable && event.key === 'Backspace' && q === '' && chosen.length) {
        emit(chosen.slice(0, -1))
      }
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHi((h) => Math.min(h + 1, items.length - (canCreate ? 0 : 1)))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHi((h) => Math.max(h - 1, 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = items[hi]
      if (item) choose(item[0])
      else if (canCreate) void create()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'Backspace' && q === '' && chosen.length && multiple) {
      emit(chosen.slice(0, -1))
    }
  }

  const common = {
    id,
    role: 'combobox' as const,
    'aria-expanded': open,
    'aria-controls': `${id}-list`,
    onKeyDown: onKey,
  }
  const single = chosen[0] ? labelOf(chosen[0]) : ''
  return (
    <div className={`acct-payf rl-combo${needed ? ' needed' : ''}`} ref={ref}>
      {searchable ? (
        <div
          className={`rl-combo-field rl-combo-chips${open ? ' open' : ''}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              event.preventDefault()
              inputRef.current?.focus()
            }
          }}
        >
          {/* While searching for a single value, the old chip makes way for the box. */}
          {!(open && !multiple) &&
            chosen.map((key) =>
              colors?.[key] ? (
                <ColorChip
                  key={key}
                  label={labelOf(key)}
                  color={colors[key]!}
                  onRemove={() => emit(chosen.filter((k) => k !== key))}
                />
              ) : (
                <Tag
                  key={key}
                  removeLabel={t('automations.combo.remove', { label: labelOf(key) })}
                  onRemove={() => emit(chosen.filter((k) => k !== key))}
                >
                  {labelOf(key)}
                </Tag>
              ),
            )}
          <input
            {...common}
            ref={inputRef}
            className="rl-combo-input"
            placeholder={
              chosen.length && !(open && !multiple)
                ? ''
                : open && single
                  ? t('automations.combo.searchNow', { value: single })
                  : placeholder
            }
            value={q}
            readOnly={isMobile}
            onFocus={() => !isMobile && openAt()}
            onClick={() => !open && openAt()}
            onChange={(event) => {
              setQ(event.target.value)
              setOpen(true)
              setHi(0)
            }}
          />
        </div>
      ) : (
        <button
          {...common}
          type="button"
          className={`rl-combo-field rl-combo-btn${single ? '' : ' empty'}`}
          onClick={() => (open ? close() : openAt())}
        >
          {single || placeholder}
        </button>
      )}
      <svg
        className="acct-payf-caret"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
      {open && isMobile && (
        <ComboSheet
          title={
            title ??
            document.querySelector(`label[for="${id}"]`)?.textContent ??
            placeholder ??
            t('automations.combo.choose')
          }
          searchable={searchable}
          multiple={multiple}
          items={all.map(([key, label]) => ({
            key,
            label,
            color: colors?.[key],
            selected: chosen.includes(key),
          }))}
          onPick={(key) =>
            multiple && chosen.includes(key) ? emit(chosen.filter((k) => k !== key)) : choose(key)
          }
          onCreate={onCreate ? (name) => void create(name) : undefined}
          onClose={close}
        />
      )}
      {open && !isMobile && (
        <div
          className="acct-payf-pop rl-combo-pop"
          style={fx ? { ...fx, width: Math.max(ref.current?.offsetWidth ?? 0, 180) } : undefined}
        >
          <div className="acct-payf-scroll" ref={popRef} id={`${id}-list`} role="listbox">
            {items.map(([key, label], index) => (
              <button
                key={key}
                type="button"
                role="option"
                aria-selected={chosen.includes(key)}
                className={`acct-payf-item${index === hi ? ' hi' : ''}${chosen.includes(key) ? ' on' : ''}`}
                onMouseEnter={() => setHi(index)}
                onMouseDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  choose(key)
                }}
              >
                {colors?.[key] && (
                  <i className="acct-payf-cdot" style={{ background: colors[key] }} />
                )}
                {label}
              </button>
            ))}
            {canCreate && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                className={`acct-payf-item rl-combo-create${hi === items.length ? ' hi' : ''}`}
                onMouseEnter={() => setHi(items.length)}
                onMouseDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  void create()
                }}
              >
                <Plus size={12} aria-hidden="true" />{' '}
                {t('automations.combo.create', { name: q.trim() })}
              </button>
            )}
            {items.length === 0 && !canCreate && (
              <div className="acct-payf-empty">
                {multiple && chosen.length && !ql
                  ? t('automations.combo.allChosen')
                  : t('automations.combo.noMatches')}
              </div>
            )}
          </div>
        </div>
      )}
      {error && (
        <span className="a3-inline-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

/** A chosen category in its own colour, as the ledger shows it, with × to take it off. */
function ColorChip({
  label,
  color,
  onRemove,
}: {
  label: string
  color: string
  onRemove: () => void
}) {
  const t = useT()
  return (
    <span className="acct-pill rl-color-chip" style={{ background: `${color}26`, color }}>
      {label}
      <button
        type="button"
        className="rl-color-chip-x"
        aria-label={t('automations.combo.remove', { label })}
        onClick={onRemove}
      >
        <X size={11} aria-hidden="true" />
      </button>
    </span>
  )
}

/** A link-style button opening a short menu that floats above the page, so a scrolling
 *  dialog body never clips it (an absolutely placed menu inside one was cut off). */
export function AnchoredMenu({
  label,
  trigger,
  items,
}: {
  label: string
  trigger: ReactNode
  items: Array<{ label: string; onSelect: () => void }>
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)
  const fx = useAnchoredFixed(open, ref as React.RefObject<HTMLElement>, 220)
  const isMobile = useIsMobile()
  useEffect(() => {
    if (!open || isMobile) return
    const onDoc = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, isMobile])
  return (
    <div className="rl-anchored" ref={ref}>
      <button
        type="button"
        className="a3-linkbtn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        // A mouse press doesn't take focus, so no keyboard ring is left on the link after a click.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
      >
        {trigger}
      </button>
      {open && isMobile && (
        <ComboSheet
          title={label}
          role="menuitem"
          items={items.map((item) => ({ key: item.label, label: item.label }))}
          onPick={(key) => items.find((item) => item.label === key)?.onSelect()}
          onClose={() => setOpen(false)}
        />
      )}
      {open && !isMobile && (
        <div
          className="acct-payf-pop rl-menu-pop"
          style={fx ?? undefined}
          role="menu"
          aria-label={label}
        >
          <div className="acct-payf-scroll">
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className="acct-payf-item"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
