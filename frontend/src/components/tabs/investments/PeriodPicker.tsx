// PeriodPicker — chooses the window the Investments header's period tile covers (issue #244).
// Desktop: the tile's own label is the trigger and opens a small popover. Phone: a chip beside
// the hero's change line opens the app's bottom sheet. Both hold the same 4×2 grid of presets
// and a "Since" date field.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from '../../../ui/icons'
import { BottomSheet } from '../../ui/BottomSheet'
import { DateField } from '../../ui/DateField'
import { useT } from '../../../i18n'
import { getBaseCurrency, localIso } from '../../../utils/format'
import {
  HEADER_PERIODS,
  isValidSince,
  sameWindow,
  type HeaderPeriod,
  type HeaderWindow,
} from './headerPeriod'

interface Props {
  value: HeaderWindow
  onChange: (w: HeaderWindow) => void
  /** What the trigger reads: the window in words (desktop) or its short code (phone). */
  triggerText: string
  presentation: 'popover' | 'sheet'
}

export function PeriodPicker({ value, onChange, triggerText, presentation }: Props) {
  const t = useT()
  const [open, setOpen] = useState(false)
  // Where the trigger was when it was clicked: the popover anchors to that, and closes on any
  // scroll or resize rather than tracking it.
  const [at, setAt] = useState<DOMRect | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const pick = (w: HeaderWindow) => {
    onChange(w)
    setOpen(false)
    trigger.current?.focus()
  }
  const sheet = presentation === 'sheet'

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={sheet ? 'mk-period-chip' : 'mk-period-btn' + (open ? ' open' : '')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('investments.period.choose', { current: triggerText })}
        onClick={(e) => {
          setAt(e.currentTarget.getBoundingClientRect())
          setOpen((o) => !o)
        }}
      >
        {triggerText}
        <ChevronDown size={sheet ? 12 : 11} strokeWidth={2} aria-hidden="true" />
      </button>
      {open &&
        (sheet ? (
          <BottomSheet title={t('investments.period.pickerTitle')} onClose={() => setOpen(false)}>
            <PeriodChoices value={value} onPick={pick} sheet />
          </BottomSheet>
        ) : (
          <Popover at={at} onClose={() => setOpen(false)}>
            <PeriodChoices value={value} onPick={pick} />
          </Popover>
        ))}
    </>
  )
}

function shortKey(p: HeaderPeriod): string {
  return `investments.period.short.${p}`
}

function PeriodChoices({
  value,
  onPick,
  sheet,
}: {
  value: HeaderWindow
  onPick: (w: HeaderWindow) => void
  sheet?: boolean
}) {
  const t = useT()
  const today = localIso()
  const [since, setSince] = useState('since' in value ? value.since : '')
  const sinceInvalid = since !== '' && !isValidSince(since, today)
  return (
    <div className={'mk-period-choices' + (sheet ? ' mk-period-choices--sheet' : '')}>
      <div className="mk-period-grid" role="group" aria-label={t('investments.period.pickerTitle')}>
        {HEADER_PERIODS.map((p) => {
          const on = sameWindow(value, { period: p })
          return (
            <button
              key={p}
              type="button"
              className={'mk-period-opt' + (on ? ' on' : '')}
              aria-pressed={on}
              onClick={() => onPick({ period: p })}
            >
              {t(shortKey(p))}
            </button>
          )
        })}
      </div>
      <form
        className="mk-period-since"
        onSubmit={(e) => {
          e.preventDefault()
          if (isValidSince(since, today)) onPick({ since })
        }}
      >
        <label htmlFor="mk-period-since-date">{t('investments.period.since')}</label>
        <DateField
          id="mk-period-since-date"
          wrapperClassName="mk-period-date"
          value={since}
          max={today}
          invalid={sinceInvalid}
          onChange={(e) => {
            const next = e.target.value
            setSince(next)
            // A complete, valid day applies at once; a half-typed one waits for Enter.
            if (isValidSince(next, today)) onPick({ since: next })
          }}
        />
      </form>
      <p className="mk-period-foot">
        {t('investments.period.footnote', { ccy: getBaseCurrency() })}
      </p>
    </div>
  )
}

const GAP = 6
const EDGE = 8
const WIDTH = 288

/** Fixed-position popover under its trigger, portaled so the masthead's rounded, clipped
 *  frame can't cut it off. A transparent scrim takes the outside click; Escape closes. */
function Popover({
  at,
  onClose,
  children,
}: {
  at: DOMRect | null
  onClose: () => void
  children: React.ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const pos = at
    ? {
        top: at.bottom + GAP,
        left: Math.min(Math.max(EDGE, at.left - 8), window.innerWidth - WIDTH - EDGE),
      }
    : null
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const onMove = () => onClose()
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
    }
  }, [onClose])
  useEffect(() => {
    // preventScroll: a scroll closes the popover, so focusing must not cause one.
    box.current
      ?.querySelector<HTMLButtonElement>('.mk-period-opt.on, .mk-period-opt')
      ?.focus({ preventScroll: true })
  }, [])
  return createPortal(
    <>
      <div className="mk-period-scrim" onClick={onClose} />
      <div
        ref={box}
        role="dialog"
        className="mk-period-pop"
        style={pos ? { top: pos.top, left: pos.left, width: WIDTH } : { visibility: 'hidden' }}
      >
        {children}
      </div>
    </>,
    document.body,
  )
}
