// A note on one of the asset's files — the same note Documents shows beside it (owner: "can't
// see the note field in the asset detail"). Saved through the asset's own file update; saving
// it empty, or Remove note, deletes it.
import { useId, useState } from 'react'
import { useCaretAtEnd } from '../../../hooks/useCaretAtEnd'
import type { AssetDoc, OwnedAsset } from '../../../types/assets'
import { Button, FormField, Modal, Stack, TextArea } from '../../ui'
import { useT } from '../../../i18n'
import * as api from './api'
import { EditorFooter, SaveError, useEditorSave } from './editorKit'

interface AttachmentNoteDialogProps {
  a: OwnedAsset
  doc: AssetDoc
  onClose(): void
  onSaved(removed: boolean): void
}

export function AttachmentNoteDialog({ a, doc, onClose, onSaved }: AttachmentNoteDialogProps) {
  const t = useT()
  const id = useId()
  const [note, setNote] = useState(doc.note ?? '')
  const { saving, save, errorFor, edited, dialogError } = useEditorSave()
  const caretAtEnd = useCaretAtEnd()

  async function write(next: string | null) {
    if (next === (doc.note ?? null)) return onClose()
    if (await save(() => api.updateDoc(a.id, doc.ref_id, { note: next }))) onSaved(next === null)
  }
  const onSave = () => void write(note.trim() || null)

  return (
    <Modal
      className="as-modal"
      open
      onClose={onClose}
      title={doc.note ? t('assets.docs.editNote') : t('assets.docs.addNote')}
      subtitle={doc.name}
      size="sm"
      footer={
        <EditorFooter
          start={
            doc.note ? (
              <Button
                variant="ghost"
                size="sm"
                className="as-footer-danger"
                disabled={saving}
                onClick={() => void write(null)}
              >
                {t('assets.docs.removeNote')}
              </Button>
            ) : null
          }
          saving={saving}
          label={t('assets.common.save')}
          onCancel={onClose}
          onSave={onSave}
        />
      }
    >
      <Stack gap="--space-6">
        <FormField
          label={t('assets.common.note')}
          htmlFor={`${id}-note`}
          error={errorFor('doc_note')}
          help={
            doc.lucius_readable
              ? t('assets.docs.noteHelpReadable')
              : t('assets.docs.noteHelpPrivate')
          }
        >
          <TextArea
            id={`${id}-note`}
            autoFocus
            onFocus={caretAtEnd}
            rows={5}
            value={note}
            maxLength={api.TEXT_CAPS.docNote}
            placeholder={t('assets.docs.notePlaceholder')}
            invalid={!!errorFor('doc_note')}
            onChange={(e) => {
              setNote(e.target.value)
              edited('doc_note')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onSave()
            }}
          />
        </FormField>
        <SaveError message={dialogError(['doc_note'])} />
      </Stack>
    </Modal>
  )
}
