import { useState } from 'react'
import { setVaultTags, type VaultItem } from '../../api/vault'
import { refreshVault, useVault } from '../../hooks/useVault'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { TagInput } from '../ui/TagInput'
import { tagCounts } from './vaultFormat'
import { Plus } from '../../ui/icons'
import { useT } from '../../i18n'

const MAX_TAGS = 10 // services/vault.py MAX_TAGS

/** The item's tags: type one and press Enter (or a comma), or pick one already in use. */
export function TagsDialog({ item, onClose }: { item: VaultItem; onClose: () => void }) {
  const tr = useT()
  const { data } = useVault()
  const [tags, setTags] = useState<string[]>(item.tags ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inUse = new Set(tags.map((t) => t.toLowerCase()))
  const suggestions = tagCounts(data?.items ?? [])
    .map((t) => t.tag)
    .filter((t) => !inUse.has(t.toLowerCase()))
  const save = async () => {
    const before = (item.tags ?? []).join('\n')
    if (tags.join('\n') === before) return onClose()
    setSaving(true)
    setError(null)
    try {
      await setVaultTags(item.id, tags)
      refreshVault()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSaving(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={tr('vault.detail.tags')}
      size="sm"
      footer={
        <div className="ui-confirm-actions">
          <Button size="sm" variant="ghost" onClick={onClose}>
            {tr('vault.dialog.cancel')}
          </Button>
          <Button size="sm" variant="primary" loading={saving} onClick={() => void save()}>
            {tr('vault.dialog.save')}
          </Button>
        </div>
      }
    >
      <div className="vault-rename vault-tags-body" data-autofocus tabIndex={-1}>
        <TagInput
          value={tags}
          onChange={setTags}
          max={MAX_TAGS}
          placeholder={tr('vault.tags.placeholder')}
        />
        {suggestions.length > 0 && tags.length < MAX_TAGS && (
          <div className="vault-tags" role="group" aria-label={tr('vault.tags.inUse')}>
            {suggestions.map((t) => (
              <button
                key={t}
                type="button"
                className="vault-tag vault-tag--add"
                aria-label={tr('vault.tags.addTag', { tag: t })}
                onClick={() => setTags([...tags, t])}
              >
                <Plus size={12} aria-hidden="true" />
                {t}
              </button>
            ))}
          </div>
        )}
        <p className="vault-rename-help">{tr('vault.tags.help')}</p>
        {error && <p className="vault-error">{error}</p>}
      </div>
    </Modal>
  )
}
