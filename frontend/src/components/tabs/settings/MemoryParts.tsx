// Pieces of the one memory UI (MemoryBrowser, shown in Settings → Memory and in the chat's memory
// dialog): the fact bullets and rows with their in-place editor and actions, the forget confirm,
// and the "Tell Lucius" box.
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Pencil, Trash2 } from '../../../ui/icons'
import { fDate } from '../../../utils/format'
import { List } from '../../ui/List'
import { SwipeActions } from '../../ui/SwipeActions'
import { useSwipeRows } from '../../ui/useSwipeRows'
import { Btn } from './ds'
import type { MemoryFact } from '../../../hooks/useMemoryFacts'
import { useT, type TFunction } from '../../../i18n'

/** A fact being edited: a box that grows to show the whole fact (facts run to several lines),
 *  Save and Cancel under it. Enter saves, Shift+Enter breaks a line; Esc is the dialog's. */
function MemoryFactEditor({
  fact,
  onCancel,
  onSave,
}: {
  fact: MemoryFact
  onCancel: () => void
  onSave: (content: string) => Promise<boolean>
}) {
  const t = useT()
  const [draft, setDraft] = useState(fact.content)
  const [saving, setSaving] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [draft])

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  async function save() {
    const text = draft.trim()
    if (!text || saving) return
    if (text === fact.content.trim()) return onCancel()
    setSaving(true)
    if (await onSave(text)) onCancel()
    setSaving(false)
  }

  return (
    <form
      className="rd-fact rd-fact-edit"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <textarea
        ref={box}
        className="rd-textarea rd-fact-edit-text"
        rows={1}
        value={draft}
        maxLength={1000}
        disabled={saving}
        aria-label={t('settings.memory.editFact', { text: fact.content })}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            void save()
          }
        }}
      />
      <div className="rd-fact-edit-acts">
        <Btn size="xs" variant="ghost" onClick={onCancel} disabled={saving}>
          {t('settings.memory.cancel')}
        </Btn>
        <Btn size="xs" type="submit" variant="primary" disabled={saving || !draft.trim()}>
          {saving ? t('settings.memory.saving') : t('settings.memory.save')}
        </Btn>
      </div>
    </form>
  )
}

/** What a row's Edit and Delete/Forget do, and what they're called to a screen reader. */
export type RowActs = {
  editLabel: string
  forgetLabel: string
  word: 'Delete' | 'Forget'
  onEdit: () => void
  onForget: () => void
}

/** `word` says which action it is; this is what it is called on screen. */
function wordLabel(word: RowActs['word'], t: TFunction): string {
  return word === 'Delete' ? t('settings.memory.delete') : t('settings.memory.forget')
}

/** A row that, where rows swipe, slides left onto Edit and Delete/Forget. */
export function MemorySwipeRow({ acts, children }: { acts: RowActs; children: ReactNode }) {
  const t = useT()
  return (
    <SwipeActions
      actions={[
        {
          label: t('settings.memory.edit'),
          ariaLabel: acts.editLabel,
          onClick: acts.onEdit,
          icon: <Pencil size={20} strokeWidth={1.8} aria-hidden="true" />,
        },
        {
          label: wordLabel(acts.word, t),
          ariaLabel: acts.forgetLabel,
          onClick: acts.onForget,
          tone: 'danger',
          icon: <Trash2 size={20} strokeWidth={1.8} aria-hidden="true" />,
        },
      ]}
    >
      {children}
    </SwipeActions>
  )
}

/** The pencil and bin that surface on hover. Where rows swipe, the row's swipe actions take
 *  their place. */
export function MemoryHoverActs({
  acts,
  className,
  size,
}: {
  acts: RowActs
  className: string
  size: number
}) {
  const t = useT()
  if (useSwipeRows()) return null
  return (
    <span className={className}>
      <button
        type="button"
        className="rd-fact-ibtn"
        title={t('settings.memory.edit')}
        aria-label={acts.editLabel}
        onClick={acts.onEdit}
      >
        <Pencil size={size} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="rd-fact-ibtn rd-fact-ibtn--forget"
        title={wordLabel(acts.word, t)}
        aria-label={acts.forgetLabel}
        onClick={acts.onForget}
      >
        <Trash2 size={size} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </span>
  )
}

type FactListProps = {
  facts: MemoryFact[]
  editingId: string | null
  onEdit: (id: string) => void
  onCancel: () => void
  onSave: (id: string, content: string) => Promise<boolean>
  onForget: (fact: MemoryFact) => void
}

function factActs(
  f: MemoryFact,
  onEdit: (id: string) => void,
  onForget: (f: MemoryFact) => void,
  t: TFunction,
): RowActs {
  return {
    editLabel: t('settings.memory.editFact', { text: f.content }),
    forgetLabel: t('settings.memory.forgetFact', { text: f.content }),
    word: 'Forget',
    onEdit: () => onEdit(f.id),
    onForget: () => onForget(f),
  }
}

/** A topic's facts as one memory, Claude-style: the design system's bullet `List`. A bullet
 *  being edited becomes the editor in place. */
export function MemoryBullets({
  facts,
  editingId,
  onEdit,
  onCancel,
  onSave,
  onForget,
}: FactListProps) {
  const t = useT()
  const swipe = useSwipeRows()
  return (
    <List>
      {facts.map((f) => {
        if (editingId === f.id)
          return (
            <li key={f.id} className="rd-mem-bullet-edit">
              <MemoryFactEditor
                fact={f}
                onCancel={onCancel}
                onSave={(content) => onSave(f.id, content)}
              />
            </li>
          )
        const acts = factActs(f, onEdit, onForget, t)
        return (
          <li key={f.id} className={swipe ? 'rd-mem-bullet rd-mem-bullet--swipe' : 'rd-mem-bullet'}>
            <MemorySwipeRow acts={acts}>
              <span className="rd-mem-bullet-t">
                {f.content}
                {f.section === 'open_items' && f.expires_at && (
                  <span className="rd-mem-bullet-until">
                    {' '}
                    {t('settings.memory.untilInline', { date: fDate(f.expires_at) })}
                  </span>
                )}
              </span>
              <MemoryHoverActs acts={acts} className="rd-mem-bullet-acts" size={14} />
            </MemorySwipeRow>
          </li>
        )
      })}
    </List>
  )
}

/** Facts listed straight under a section (open items, older memories) as rows shaped like the
 *  topic rows: the text where a topic's name and summary go, an open item's end date in the
 *  date column. A row being edited becomes the editor in place. */
export function MemoryFactRows({
  facts,
  editingId,
  onEdit,
  onCancel,
  onSave,
  onForget,
}: FactListProps) {
  const t = useT()
  return facts.map((f) => {
    if (editingId === f.id)
      return (
        <MemoryFactEditor
          key={f.id}
          fact={f}
          onCancel={onCancel}
          onSave={(content) => onSave(f.id, content)}
        />
      )
    const acts = factActs(f, onEdit, onForget, t)
    return (
      <MemorySwipeRow key={f.id} acts={acts}>
        <div className="rd-mem-topic">
          <div className="rd-mem-topic-open rd-mem-fact-body">
            <span className="rd-mem-fact-t">{f.content}</span>
            {f.expires_at && (
              <span className="rd-mem-topic-date">
                {t('settings.memory.until', { date: fDate(f.expires_at) })}
              </span>
            )}
          </div>
          <MemoryHoverActs acts={acts} className="rd-mem-topic-acts" size={16} />
        </div>
      </MemorySwipeRow>
    )
  })
}

export type PendingForget =
  | { kind: 'one'; fact: MemoryFact }
  | { kind: 'all'; count: number }
  | { kind: 'topic'; name: string; section: string; ids: string[]; named: boolean }

/** "Forget this memory?" — Forget is a REST delete outside an AI turn, so no checkpoint backs it
 *  and the only recovery is a backup: it asks first, like Claude's memory. Esc and the scrim
 *  cancel (Esc via the dialog's own onClose, which owns the key). */
export function ForgetConfirm({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: PendingForget
  onCancel: () => void
  onConfirm: () => void
}) {
  const t = useT()
  const title =
    pending.kind === 'one'
      ? t('settings.memory.forget.oneTitle')
      : pending.kind === 'topic'
        ? t('settings.memory.forget.topicTitle', { name: pending.name })
        : t('settings.memory.forget.allTitle', { count: pending.count })
  const body =
    pending.kind === 'one'
      ? t('settings.memory.forget.oneBody')
      : pending.kind === 'topic'
        ? t('settings.memory.forget.topicBody', { count: pending.ids.length })
        : t('settings.memory.forget.allBody')
  return (
    <div
      className="rd-confirm-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div
        className="rd-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="rd-forget-title"
        aria-describedby="rd-forget-body"
      >
        <div className="rd-confirm-title" id="rd-forget-title">
          {title}
        </div>
        <p className="rd-confirm-body" id="rd-forget-body">
          {body}
        </p>
        <div className="rd-confirm-acts">
          <Btn autoFocus onClick={onCancel}>
            {t('settings.memory.cancel')}
          </Btn>
          <Btn variant="danger" onClick={onConfirm}>
            {pending.kind === 'all' ? t('settings.memory.forget.all') : t('settings.memory.forget')}
          </Btn>
        </div>
      </div>
    </div>
  )
}
