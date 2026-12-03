// The asset page's "Documents" sub-tab — the documents and photos that go with the asset: a
// purchase agreement, receipts, a warranty. Add files with the button or by dropping them on the
// page (docUpload.ts); rename one; write a note on one (the note Documents shows too); remove
// one (it asks first: the file itself is deleted too, and that can't be undone — RFC §3.9);
// choose whether Lucius may read each.
import { useId, useRef, useState, type ChangeEvent } from 'react'
import { useIsMobile } from '../../../hooks/useIsMobile'
import type { AssetDoc, OwnedAsset } from '../../../types/assets'
import {
  ActionMenu,
  Button,
  Cluster,
  ConfirmDialog,
  EmptyState,
  FormField,
  Modal,
  Stack,
  Switch,
  Text,
  TextField,
} from '../../ui'
import { MoreVertical } from '../../../ui/icons'
import { useT, type TFunction } from '../../../i18n'
import * as api from './api'
import { attachmentsHint } from './assetCategoryRules'
import { monthYear } from './assetsData'
import { AttachmentViewer, docFileUrl, isImageDoc } from './AttachmentViewer'
import { AttachmentNoteDialog } from './AttachmentNoteDialog'
import { useDocUpload, type DocUpload } from './docUpload'
import { EditorFooter, SaveError, useEditorSave } from './editorKit'
import { Icons } from './icons'

/** What the server can read — images, statements and spreadsheets (RFC §3.9). */
const ACCEPT = 'image/*,.pdf,.csv,.xls,.xlsx,.ofx,.qfx,.qif'

/** A file row's menu — the same vertical ⋮ as the file's row in Documents. */
const KEBAB = <MoreVertical size={18} aria-hidden="true" />

export interface AttachmentsProps {
  a: OwnedAsset
  /** The page's upload, shared with a drop on the page; the tab keeps its own without one. */
  upload?: DocUpload
  onToast(message: string): void
}

interface DocsTableProps {
  a: OwnedAsset
  onOpen(doc: AssetDoc): void
  onToggle(doc: AssetDoc, readable: boolean): void
  onRename(doc: AssetDoc): void
  onNote(doc: AssetDoc): void
  onRemove(doc: AssetDoc): void
}

function noteItem(doc: AssetDoc, onNote: (doc: AssetDoc) => void, t: TFunction) {
  return {
    label: doc.note ? t('assets.docs.editNote') : t('assets.docs.addNote'),
    onSelect: () => onNote(doc),
  }
}

// An image shows itself; anything else, the file icon in a box of the same size, so every
// name starts at the same place.
function DocThumb({ doc }: { doc: AssetDoc }) {
  if (!isImageDoc(doc))
    return <span className="as-doc-thumb as-doc-thumb-icon">{Icons.doc!()}</span>
  return <img className="as-doc-thumb" src={docFileUrl(doc)} alt="" loading="lazy" />
}

/** Each row opens its file; the switch and the ⋮ menu are their own controls. */
function DocsTable({ a, onOpen, onToggle, onRename, onNote, onRemove }: DocsTableProps) {
  const t = useT()
  return (
    <div className="as-tbl-wrap">
      <div className="as-tbl-scroll">
        <table className="as-tbl" style={{ minWidth: 520 }}>
          <thead>
            <tr>
              <th className="l">{t('assets.docs.file')}</th>
              <th>{t('assets.docs.added_col')}</th>
              <th style={{ textAlign: 'right' }}>{t('assets.docs.luciusCanRead')}</th>
              <th>
                <span className="ui-visually-hidden">{t('assets.docs.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {a.docs.map((d) => (
              <tr key={d.ref_id} className="data" onClick={() => onOpen(d)}>
                <td className="l">
                  <button
                    type="button"
                    className="as-doc-open as-tname"
                    onClick={(e) => {
                      e.stopPropagation()
                      onOpen(d)
                    }}
                  >
                    <DocThumb doc={d} />
                    <span className="as-doc-name">
                      <span>{d.name}</span>
                      {d.note && <span className="as-doc-note">{d.note}</span>}
                    </span>
                  </button>
                </td>
                <td className="dim">{monthYear(d.added_on)}</td>
                <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                  <Switch
                    aria-label={t('assets.docs.luciusCanReadName', { name: d.name })}
                    checked={d.lucius_readable}
                    onChange={(e) => onToggle(d, e.target.checked)}
                  />
                </td>
                <td className="as-doc-menu" onClick={(e) => e.stopPropagation()}>
                  <ActionMenu
                    className="as-doc-kebab"
                    label={t('assets.docs.moreActions', { name: d.name })}
                    trigger={KEBAB}
                    items={[
                      { label: t('assets.docs.rename'), onSelect: () => onRename(d) },
                      noteItem(d, onNote, t),
                      {
                        label: t('assets.docs.remove'),
                        tone: 'danger',
                        onSelect: () => onRemove(d),
                      },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

interface RenameFileDialogProps {
  a: OwnedAsset
  doc: AssetDoc
  onClose(): void
  onRenamed(): void
}

/** Phone: each file is one row that opens it — its note, date and whether Lucius reads it under
 *  the name, and every other control in its ⋯ menu (a table would scroll them out of reach). */
function DocsList({ a, onOpen, onToggle, onRename, onNote, onRemove }: DocsTableProps) {
  const t = useT()
  return (
    <div className="as-doc-list">
      {a.docs.map((d) => (
        <div key={d.ref_id} className="as-doc-list-row">
          <button type="button" className="as-doc-open as-doc-list-main" onClick={() => onOpen(d)}>
            <DocThumb doc={d} />
            <span className="as-doc-list-text">
              <Text size="sm" weight={600} truncate>
                {d.name}
              </Text>
              {d.note && (
                <Text size="xs" tone="faint" truncate>
                  {d.note}
                </Text>
              )}
              <Text size="xs" tone="faint">
                {monthYear(d.added_on)} ·{' '}
                {d.lucius_readable
                  ? t('assets.docs.luciusCanRead')
                  : t('assets.docs.luciusCantRead')}
              </Text>
            </span>
          </button>
          <ActionMenu
            className="as-doc-kebab"
            label={t('assets.docs.moreActions', { name: d.name })}
            trigger={KEBAB}
            items={[
              { label: t('assets.docs.rename'), onSelect: () => onRename(d) },
              noteItem(d, onNote, t),
              {
                label: d.lucius_readable
                  ? t('assets.docs.dontLetLuciusRead')
                  : t('assets.docs.letLuciusRead'),
                onSelect: () => onToggle(d, !d.lucius_readable),
              },
              { label: t('assets.docs.remove'), tone: 'danger', onSelect: () => onRemove(d) },
            ]}
          />
        </div>
      ))}
    </div>
  )
}

/** "Rename file" — the name it goes by here and in Documents (the file itself is untouched). */
function RenameFileDialog({ a, doc, onClose, onRenamed }: RenameFileDialogProps) {
  const t = useT()
  const id = useId()
  const [name, setName] = useState(doc.name)
  const { saving, save, check, errorFor, edited, dialogError } = useEditorSave()

  async function onSave() {
    const clean = name.split(/\s+/).filter(Boolean).join(' ')
    if (!check({ name: clean ? undefined : t('assets.forms.enterName') })) return
    if (clean === doc.name) return onClose()
    if (await save(() => api.updateDoc(a.id, doc.ref_id, { name: clean }))) onRenamed()
  }

  return (
    <Modal
      className="as-modal"
      open
      onClose={onClose}
      title={t('assets.docs.renameFile')}
      subtitle={a.name}
      size="sm"
      footer={
        <EditorFooter
          saving={saving}
          label={t('assets.common.save')}
          onCancel={onClose}
          onSave={onSave}
        />
      }
    >
      <Stack gap="--space-6">
        <FormField
          label={t('assets.common.name')}
          htmlFor={`${id}-name`}
          required
          error={errorFor('name')}
        >
          <TextField
            id={`${id}-name`}
            autoFocus
            invalid={!!errorFor('name')}
            value={name}
            maxLength={api.TEXT_CAPS.docName}
            // The whole name: it is a label (the file keeps its own name), so typing replaces it.
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              setName(e.target.value)
              edited('name')
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              void onSave()
            }}
          />
        </FormField>
        <SaveError message={dialogError(['name'])} />
      </Stack>
    </Modal>
  )
}

interface RemoveFileConfirmProps {
  a: OwnedAsset
  doc: AssetDoc
  onClose(): void
  onRemoved(): void
}

/** "Remove this file?" — it waits for the server and says why a refusal refused. */
function RemoveFileConfirm({ a, doc, onClose, onRemoved }: RemoveFileConfirmProps) {
  const t = useT()
  const { saving, save, dialogError } = useEditorSave()
  async function confirm() {
    if (await save(() => api.removeDoc(a.id, doc.ref_id))) onRemoved()
  }
  return (
    <ConfirmDialog
      data={{
        title: t('assets.docs.removeTitle'),
        body: (
          <>
            {t('assets.docs.removeBody', { name: doc.name })}
            <SaveError message={dialogError([])} />
          </>
        ),
        confirmLabel: saving ? t('assets.docs.removing') : t('assets.docs.remove'),
        danger: true,
        confirmDisabled: saving,
      }}
      onConfirm={() => void confirm()}
      onCancel={onClose}
    />
  )
}

export function Attachments({ a, upload: shared, onToast }: AttachmentsProps) {
  const t = useT()
  const fileRef = useRef<HTMLInputElement>(null)
  const own = useDocUpload(a, onToast)
  const upload = shared ?? own
  const isMobile = useIsMobile()
  const [viewing, setViewing] = useState<AssetDoc | null>(null)
  const [renaming, setRenaming] = useState<AssetDoc | null>(null)
  const [noting, setNoting] = useState<AssetDoc | null>(null)
  const [removing, setRemoving] = useState<AssetDoc | null>(null)

  function add(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    // Cleared at once, so choosing the same file again still fires a change.
    e.target.value = ''
    void upload.addFiles(files)
  }

  async function toggle(doc: AssetDoc, readable: boolean) {
    try {
      await api.updateDoc(a.id, doc.ref_id, { lucius_readable: readable })
    } catch (e) {
      onToast(e instanceof Error ? e.message : t('assets.common.didntSave'))
    }
  }

  const addFile = (
    <Button
      variant="secondary"
      size="sm"
      disabled={upload.saving}
      onClick={() => fileRef.current?.click()}
    >
      {upload.saving ? t('assets.docs.adding') : t('assets.docs.addFile')}
    </Button>
  )
  const docControls: DocsTableProps = {
    a,
    onOpen: setViewing,
    onToggle: (d, readable) => void toggle(d, readable),
    onRename: setRenaming,
    onNote: setNoting,
    onRemove: setRemoving,
  }
  // Only where a mouse can drag a file here — never on a phone.
  const dropHint = (
    <Text as="span" size="xs" tone="faint" className="as-drop-hint">
      {t('assets.docs.dropHint')}
    </Text>
  )

  return (
    <>
      <Stack gap="--space-4" className="as-tab-panel">
        <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={add} />
        {a.docs.length > 0 ? (
          <>
            {isMobile ? <DocsList {...docControls} /> : <DocsTable {...docControls} />}
            <SaveError message={upload.error} />
            {/* Under the files, where the next one goes (owner, 2026-09-28). */}
            <Cluster gap="--space-3">
              {addFile}
              {dropHint}
            </Cluster>
          </>
        ) : (
          <>
            <div className="as-tbl-wrap">
              <EmptyState
                title={t('assets.docs.emptyTitle')}
                body={attachmentsHint(a.category)}
                action={
                  <Stack gap="--space-2" align="center">
                    {addFile}
                    {dropHint}
                  </Stack>
                }
              />
            </div>
            <SaveError message={upload.error} />
          </>
        )}
      </Stack>
      {viewing && <AttachmentViewer a={a} doc={viewing} onClose={() => setViewing(null)} />}
      {renaming && (
        <RenameFileDialog
          a={a}
          doc={renaming}
          onClose={() => setRenaming(null)}
          onRenamed={() => {
            setRenaming(null)
            onToast(t('assets.docs.renamed'))
          }}
        />
      )}
      {noting && (
        <AttachmentNoteDialog
          a={a}
          doc={noting}
          onClose={() => setNoting(null)}
          onSaved={(removed) => {
            setNoting(null)
            onToast(removed ? t('assets.docs.noteRemoved') : t('assets.sections.noteSaved'))
          }}
        />
      )}
      {removing && (
        <RemoveFileConfirm
          a={a}
          doc={removing}
          onClose={() => setRemoving(null)}
          onRemoved={() => {
            setRemoving(null)
            onToast(t('assets.docs.removed'))
          }}
        />
      )}
    </>
  )
}
