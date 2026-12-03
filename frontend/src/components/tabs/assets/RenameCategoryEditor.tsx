// Rename or change category — the asset's name, the line under it, and its category. Saves
// exactly {name, description, category} (RFC §3.4): its facts are never sent, so a category
// change keeps every one of them (the Details section re-reads them for the new category).
import { useId, useState } from 'react'
import type { AssetCategory, OwnedAsset } from '../../../types/assets'
import { FormField, Modal, Select, Stack, TextField } from '../../ui'
import * as api from './api'
import { BUILTIN_CATS, catOf, localizeCats } from './assetsData'
import { Trans } from '../../../i18n/Trans'
import { useT } from '../../../i18n'
import { EditorFooter, SaveError, useEditorSave } from './editorKit'
import { Icons } from './icons'

const FIELDS = ['name', 'description', 'category'] as const

/** Every category to move to — the asset's own too, even if it is no longer listed. */
function categoryOptions(list: AssetCategory[], current: string) {
  const options = list.map((c) => ({ value: c.key, label: c.label }))
  if (!list.some((c) => c.key === current)) options.push({ value: current, label: current })
  return options
}

function MoveHint({ label }: { label: string }) {
  return (
    <div className="as-hint">
      {Icons.clock!({ width: 14, height: 14 })}
      <span>
        <Trans k="assets.rename.moveHint" values={{ b: (c) => <b>{c}</b>, label }} />
      </span>
    </div>
  )
}

export interface RenameCategoryEditorProps {
  a: OwnedAsset
  cats: AssetCategory[]
  onClose(): void
  onSaved(message: string): void
}

export function RenameCategoryEditor({ a, cats, onClose, onSaved }: RenameCategoryEditorProps) {
  const t = useT()
  const id = useId()
  const [name, setName] = useState(a.name)
  const [description, setDescription] = useState(a.description)
  const [category, setCategory] = useState(a.category)
  const { saving, save, check, errorFor, edited, dialogError } = useEditorSave()
  const list = cats.length ? cats : localizeCats(BUILTIN_CATS)

  async function onSave() {
    if (!check({ name: name.trim() ? undefined : t('assets.forms.enterName') })) return
    const changes = { name: name.trim(), description: description.trim(), category }
    if (await save(() => api.updateAsset(a.id, changes))) onSaved(t('assets.rename.saved'))
  }

  return (
    <Modal
      className="as-modal"
      open
      onClose={onClose}
      title={t('assets.detail.renameOrCategory')}
      subtitle={a.name}
      size="md"
      footer={
        <EditorFooter
          saving={saving}
          label={t('assets.common.saveChanges')}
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
            maxLength={api.TEXT_CAPS.name}
            onChange={(e) => {
              setName(e.target.value)
              edited('name')
            }}
          />
        </FormField>
        <FormField
          label={t('assets.rename.description')}
          htmlFor={`${id}-description`}
          error={errorFor('description')}
        >
          <TextField
            id={`${id}-description`}
            invalid={!!errorFor('description')}
            value={description}
            maxLength={api.TEXT_CAPS.description}
            onChange={(e) => {
              setDescription(e.target.value)
              edited('description')
            }}
          />
        </FormField>
        <FormField
          label={t('assets.rename.category')}
          htmlFor={`${id}-category`}
          error={errorFor('category')}
        >
          <Select
            id={`${id}-category`}
            invalid={!!errorFor('category')}
            value={category}
            options={categoryOptions(list, a.category)}
            onChange={(e) => {
              setCategory(e.target.value)
              edited('category')
            }}
          />
        </FormField>
        {category !== a.category && <MoveHint label={catOf(list, category).label} />}
        <SaveError message={dialogError(FIELDS)} />
      </Stack>
    </Modal>
  )
}
