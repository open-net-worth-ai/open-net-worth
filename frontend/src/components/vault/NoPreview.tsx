import type { VaultItem } from '../../api/vault'
import { VaultKindIcon } from './VaultList'
import { useT } from '../../i18n'

/** The preview's place for a file that has none (or can't be drawn): the same size as a
 *  preview, so every item's page has the same shape, saying to download it. */
export function NoPreview({ item, reason }: { item: VaultItem; reason?: string }) {
  const t = useT()
  return (
    <div className="vault-preview-none">
      <VaultKindIcon item={item} size={28} />
      <p className="vault-preview-none-title">{t('vault.preview.noneTitle')}</p>
      <p className="vault-preview-none-hint">
        {reason ? `${reason}.` : t('vault.preview.noneHint')}
      </p>
    </div>
  )
}
