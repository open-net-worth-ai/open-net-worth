import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../ui'
import { Plus } from '../../ui/icons'
import { useT } from '../../i18n'

interface CreateSkillMenuProps {
  onCreateWithLucius: () => void
  onWriteInstructions: () => void
  onUpload: () => void
  onBrowseStarters: () => void
}

/**
 * "+ New skill" dropdown menu in the PageHeader.
 * Uses the KebabMenu outside-click / Escape pattern but rendered as a full
 * dropdown (not a ⋯ trigger) — per spec: NOT a new ui/ primitive, just a
 * positioned panel with outside-click + Escape.
 *
 * Items:
 *   "Create with Lucius"        — runs the skill-creator skill in chat
 *   "Write skill instructions"  — opens SkillEditor (prompt authoring)
 *   "Upload a skill"            — opens UploadSkillModal
 *   "Browse starter skills"     — opens BrowseStartersModal
 *
 * MUST say "Lucius", never "Claude".
 */
export function CreateSkillMenu({
  onCreateWithLucius,
  onWriteInstructions,
  onUpload,
  onBrowseStarters,
}: CreateSkillMenuProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [dropUp, setDropUp] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // Flip the menu above the trigger when it would clip the viewport bottom.
  useLayoutEffect(() => {
    if (!open || !wrapRef.current || !menuRef.current) return
    const trigger = wrapRef.current.getBoundingClientRect()
    const menuH = menuRef.current.offsetHeight
    const spaceBelow = window.innerHeight - trigger.bottom
    setDropUp(spaceBelow < menuH + 8 && trigger.top > menuH + 8)
  }, [open])

  // Outside-click + Escape to close.
  useEffect(() => {
    if (!open) return
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function pick(fn: () => void) {
    setOpen(false)
    fn()
  }

  const items: { label: string; sub: string; onClick: () => void }[] = [
    {
      label: t('skills.menu.withLucius'),
      sub: t('skills.menu.withLuciusSub'),
      onClick: () => pick(onCreateWithLucius),
    },
    {
      label: t('skills.menu.write'),
      sub: t('skills.menu.writeSub'),
      onClick: () => pick(onWriteInstructions),
    },
    {
      label: t('skills.menu.upload'),
      sub: t('skills.menu.uploadSub'),
      onClick: () => pick(onUpload),
    },
    {
      label: t('skills.menu.starters'),
      sub: t('skills.menu.startersSub'),
      onClick: () => pick(onBrowseStarters),
    },
  ]

  return (
    <div className="create-menu-wrap" ref={wrapRef}>
      <Button
        variant="primary"
        size="sm"
        iconLeft={<Plus size={14} aria-hidden="true" />}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {t('skills.editor.newTitle')}
      </Button>

      {open && (
        <div
          ref={menuRef}
          className={`create-menu-dropdown${dropUp ? ' create-menu-dropdown--up' : ''}`}
          role="menu"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className="create-menu-item"
              onClick={item.onClick}
            >
              <span className="create-menu-item__label">{item.label}</span>
              <span className="create-menu-item__subtitle">{item.sub}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
