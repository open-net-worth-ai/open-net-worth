// Settings → Memory → Start import: copy a prompt for another assistant, paste what it printed,
// review where every line would go, and only then save the ones you keep. Nothing is written
// before "Import N".
import { useEffect, useState } from 'react'
import { invalidateQueryCache } from '../../../state/queryCache'
import { MEMORY_FACTS_KEY } from '../../../hooks/useMemoryFacts'
import {
  IMPORT_MAX_CHARS,
  applyImport,
  getImportPrompt,
  previewImport,
  type ImportItem,
} from '../../../hooks/memoryImport'
import { Btn, Modal } from './ds'
import type { Toast } from './ds'
import { SECTIONS } from './memoryGroups'
import { t as tNow, useT, type TFunction } from '../../../i18n'

type Step = 'prompt' | 'paste' | 'review'

const FIELD_LABELS: Record<string, string> = {
  name: 'settings.memoryImport.field.name',
  nickname: 'settings.memoryImport.field.nickname',
  marital_status: 'settings.memoryImport.field.maritalStatus',
  employment_types: 'settings.memoryImport.field.employment',
  risk_tolerance: 'settings.memoryImport.field.riskTolerance',
}

const GROUP_TITLES: Record<string, string> = {
  profile: 'settings.memoryImport.group.profile',
  instructions: 'settings.memoryImport.group.instructions',
  skip: 'settings.memoryImport.group.skipped',
}

const sectionLabel = (t: TFunction, key?: string) =>
  SECTIONS.find((s) => s.key === key)?.label ?? t('settings.memory.section.other')

const joined = (v?: string | string[] | null) => (Array.isArray(v) ? v.join(', ') : (v ?? ''))

/** The words the user reads for an item: what would be saved, not the raw line. A profile field
 *  that already has a value shows it too. */
function itemText(i: ImportItem, t: TFunction): string {
  if (i.destination === 'profile') {
    const now = joined(i.current)
    const fieldKey = FIELD_LABELS[i.field ?? '']
    const field = fieldKey ? t(fieldKey) : (i.field ?? '')
    const value = joined(i.value)
    return now
      ? t('settings.memoryImport.fieldNow', { field, value, now })
      : t('settings.memoryImport.field', { field, value })
  }
  if (i.destination === 'instructions') return joined(i.value) || i.line
  if (i.destination === 'memory') return i.content || i.line
  return i.line
}

/** The review's groups, in the order the user reads them. Memory is split per section · topic.
 *  Grouped by an id, not by the title the user reads, so a translation never merges or reorders. */
function groupItems(
  items: ImportItem[],
  t: TFunction,
): { id: string; title: string; entries: [ImportItem, number][] }[] {
  const groups = new Map<string, { title: string; entries: [ImportItem, number][] }>()
  items.forEach((item, n) => {
    const memory = item.destination === 'memory'
    const id = memory
      ? `memory:${item.section ?? ''}:${item.topic ?? ''}`
      : GROUP_TITLES[item.destination]
        ? item.destination
        : 'skip'
    const title = memory
      ? item.topic
        ? `${sectionLabel(t, item.section)} · ${item.topic}`
        : sectionLabel(t, item.section)
      : t(GROUP_TITLES[id] ?? 'settings.memoryImport.group.skipped')
    const group = groups.get(id) ?? { title, entries: [] }
    group.entries.push([item, n])
    groups.set(id, group)
  })
  const order = (id: string) => {
    if (id === 'skip') return 3
    const fixed = ['profile', 'instructions'].indexOf(id)
    return fixed >= 0 ? fixed : 2
  }
  return [...groups].map(([id, g]) => ({ id, ...g })).sort((x, y) => order(x.id) - order(y.id))
}

/** What the pasted line said, when the saved text is not simply that. */
function pastedLine(i: ImportItem): string {
  if (i.destination === 'skip') return ''
  const saved = i.destination === 'memory' ? i.content : joined(i.value)
  return (saved ?? '').trim() === i.line.trim() ? '' : i.line
}

function summary(applied: number, rejected: number, t: TFunction): string {
  const parts = [t('settings.memoryImport.imported', { count: applied })]
  if (rejected) parts.push(t('settings.memoryImport.notImported', { count: rejected }))
  return parts.join(' · ')
}

export function MemoryImport({ onClose, toast }: { onClose: () => void; toast: Toast }) {
  const t = useT()
  const [step, setStep] = useState<Step>('prompt')
  const [prompt, setPrompt] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [items, setItems] = useState<ImportItem[]>([])
  const [kept, setKept] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    getImportPrompt().then(
      (p) => live && setPrompt(p),
      () => live && setError(tNow('settings.memoryImport.promptFailed')),
    )
    return () => {
      live = false
    }
  }, [])

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt ?? '')
      toast(t('settings.memoryImport.copied'))
    } catch {
      toast(t('settings.memoryImport.copyFailed'))
    }
  }

  async function review() {
    setBusy(true)
    setError('')
    try {
      const found = await previewImport(text)
      setItems(found)
      setKept(new Set(found.flatMap((i, n) => (i.destination === 'skip' ? [] : [n]))))
      setStep('review')
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.memoryImport.readFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      const out = await applyImport(items.filter((_, n) => kept.has(n)))
      const applied = out.applied.profile + out.applied.instructions + out.applied.memory
      invalidateQueryCache(MEMORY_FACTS_KEY)
      invalidateQueryCache('/api/profile')
      toast(summary(applied, out.rejected.length, t))
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.memoryImport.importFailed'))
      setBusy(false)
    }
  }

  const toggle = (n: number) =>
    setKept((k) => {
      const next = new Set(k)
      if (!next.delete(n)) next.add(n)
      return next
    })

  const length = text.trim().length
  // Escape, the scrim and X wait out a request, like Cancel and Back do.
  const close = () => {
    if (!busy) onClose()
  }
  const tooLong = length > IMPORT_MAX_CHARS
  const footer = (
    <div className="rd-mi-foot">
      {step !== 'prompt' && (
        <Btn onClick={() => setStep(step === 'review' ? 'paste' : 'prompt')} disabled={busy}>
          {t('settings.memoryImport.back')}
        </Btn>
      )}
      <span className="rd-mi-foot-gap" />
      <Btn onClick={onClose} disabled={busy}>
        {t('settings.memoryImport.cancel')}
      </Btn>
      {step === 'prompt' && (
        <Btn variant="primary" onClick={() => setStep('paste')} disabled={!prompt}>
          {t('settings.memoryImport.next')}
        </Btn>
      )}
      {step === 'paste' && (
        <Btn
          variant="primary"
          onClick={() => void review()}
          disabled={busy || !text.trim() || tooLong}
        >
          {busy ? t('settings.memoryImport.reading') : t('settings.memoryImport.review')}
        </Btn>
      )}
      {step === 'review' && (
        <Btn variant="primary" onClick={() => void save()} disabled={busy || kept.size === 0}>
          {busy
            ? t('settings.memoryImport.importing')
            : t('settings.memoryImport.importN', { count: kept.size })}
        </Btn>
      )}
    </div>
  )

  return (
    <Modal title={t('settings.memoryImport.title')} size="lg" onClose={close} footer={footer}>
      <div className="rd-mi">
        <div className="rd-help">
          {t('settings.memoryImport.step', {
            n: ['prompt', 'paste', 'review'].indexOf(step) + 1,
            total: 3,
          })}
        </div>
        {error && (
          <div className="rd-mi-error" role="alert">
            {error}
          </div>
        )}
        {step === 'prompt' && (
          <>
            <p className="rd-mi-lead">{t('settings.memoryImport.promptLead')}</p>
            <pre className="rd-mi-prompt">{prompt ?? t('settings.memoryImport.loading')}</pre>
            <Btn size="xs" onClick={() => void copyPrompt()} disabled={!prompt}>
              {t('settings.memoryImport.copyPrompt')}
            </Btn>
          </>
        )}
        {step === 'paste' && (
          <>
            <p className="rd-mi-lead">{t('settings.memoryImport.pasteLead')}</p>
            <textarea
              className="rd-textarea rd-mi-paste"
              aria-label={t('settings.memoryImport.pastedLabel')}
              rows={10}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="[2026-03-01] - …"
            />
            <div className={'rd-mi-count' + (tooLong ? ' over' : '')}>
              {length.toLocaleString('en-US')} / {IMPORT_MAX_CHARS.toLocaleString('en-US')}
            </div>
          </>
        )}
        {step === 'review' && <ReviewList items={items} kept={kept} onToggle={toggle} />}
      </div>
    </Modal>
  )
}

function ReviewList({
  items,
  kept,
  onToggle,
}: {
  items: ImportItem[]
  kept: Set<number>
  onToggle: (n: number) => void
}) {
  const t = useT()
  if (!items.length) return <p className="rd-mi-lead">{t('settings.memoryImport.nothing')}</p>
  return (
    <>
      <p className="rd-mi-lead">{t('settings.memoryImport.reviewLead')}</p>
      {groupItems(items, t).map((g) => (
        <section key={g.id} className="rd-mi-group">
          <h3 className="rd-mi-group-h">{g.title}</h3>
          {g.entries.map(([item, n]) => {
            const skip = item.destination === 'skip'
            return (
              <div key={n} className="rd-mi-item">
                <input
                  id={`mi-${n}`}
                  type="checkbox"
                  checked={kept.has(n)}
                  disabled={skip}
                  onChange={() => onToggle(n)}
                />
                <div className="rd-mi-item-body">
                  <label htmlFor={`mi-${n}`}>{itemText(item, t)}</label>
                  {pastedLine(item) && (
                    <div className="rd-mi-said">
                      {t('settings.memoryImport.pasted', { line: pastedLine(item) })}
                    </div>
                  )}
                  <div className="rd-help">{item.reason}</div>
                </div>
              </div>
            )
          })}
        </section>
      ))}
    </>
  )
}
