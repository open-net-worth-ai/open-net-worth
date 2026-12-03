// The parts of an item's page below its preview: ONE action bar, then grouped cards — Note
// (once written), Details, Settings (your own files) and Manage. Replaced a lone "Ask Lucius"
// button and a row of equal-weight buttons that wrapped onto a second line (owner: "the layout
// is not good").
import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { updateVaultFile, type VaultFileDetails, type VaultItem } from '../../api/vault'
import { refreshVault } from '../../hooks/useVault'
import { useLuciusMention } from '../../state/chatComposer'
import type { ArtifactRef } from '../../types/chat'
import { downloadArtifact } from '../../utils/useArtifactContent'
import {
  ArrowLeftRight,
  Box,
  Check,
  Download,
  FolderMinus,
  Landmark,
  Pencil,
  LuciusMark,
  StickyNote,
  Tags,
  Trash2,
} from '../../ui/icons'
import { Switch } from '../ui/Switch'
import { TextField } from '../ui/TextField'
import { ItemActionDialog, type ItemAction } from './ItemActionDialog'
import { removalActions } from './vaultFormat'
import { useT } from '../../i18n'

const ICON = { size: 16, strokeWidth: 1.8 } as const

/** Where the item is managed: a receipt's transaction, a statement's account, an asset. */
function LinkedTile({ item }: { item: VaultItem }) {
  const navigate = useNavigate()
  const t = useT()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const go = (to: string, search: Record<string, string>) => void navigate({ to, search } as any)
  let tile: [string, string, ReactNode, () => void] | null = null
  if (item.kind === 'receipt' && item.transaction_id) {
    const txn = item.transaction_id
    tile = [
      t('vault.detail.viewTransaction'),
      t('vault.detail.transaction'),
      <ArrowLeftRight {...ICON} />,
      () => go('/accounts', { txn }),
    ]
  } else if (item.kind === 'statement' && item.account_id) {
    const account = item.account_id
    tile = [
      t('vault.detail.openAccount'),
      t('vault.detail.account'),
      <Landmark {...ICON} />,
      () => go('/accounts', { account }),
    ]
  } else if (item.kind === 'asset' && item.asset_id) {
    const id = item.asset_id
    tile = [
      t('vault.detail.openAsset'),
      t('vault.detail.asset'),
      <Box {...ICON} />,
      () => go('/assets', { id }),
    ]
  }
  if (!tile) return null
  const [name, label, icon, onClick] = tile
  return (
    <button type="button" className="vault-action-tile" aria-label={name} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}

export function ActionBar({
  item,
  artifact,
  onAsked,
}: {
  item: VaultItem
  artifact: ArtifactRef
  onAsked?: () => void
}) {
  const mention = useLuciusMention()
  const t = useT()
  const [asked, setAsked] = useState(false)
  return (
    <div className="vault-action-bar">
      {!item.private && (
        <button
          type="button"
          className="vault-action-tile vault-action-tile--lucius"
          aria-label={asked ? t('vault.detail.addedToMessage') : t('vault.detail.askLuciusAbout')}
          onClick={() => {
            mention({ type: 'document', ref: item.id, label: item.title }, { open: false })
            setAsked(true)
            onAsked?.()
          }}
        >
          {asked ? <Check {...ICON} /> : <LuciusMark {...ICON} />}
          <span>{asked ? t('vault.detail.added') : t('vault.detail.askLucius')}</span>
        </button>
      )}
      <LinkedTile item={item} />
      {item.kind === 'artifact' ? (
        <button
          type="button"
          className="vault-action-tile"
          onClick={() => void downloadArtifact(artifact)}
        >
          <Download {...ICON} />
          <span>{t('vault.detail.download')}</span>
        </button>
      ) : item.file_url ? (
        <a className="vault-action-tile" href={item.file_url} download={item.filename || true}>
          <Download {...ICON} />
          <span>{t('vault.detail.download')}</span>
        </a>
      ) : null}
    </div>
  )
}

/** Year and Private for your own files; Private alone for an asset's file — its asset page's
 *  "Lucius can read" switch, flipped (owner: "i can't see we can control that in the document
 *  modal"). */
export function SettingsCard({ item }: { item: VaultItem }) {
  const t = useT()
  const [year, setYear] = useState(item.year ? String(item.year) : '')
  const [error, setError] = useState<string | null>(null)
  // The switch moves on the tap; the stored value takes over once it changes.
  const [privatePending, setPrivatePending] = useState<{ value: boolean; basis: boolean } | null>(
    null,
  )
  const privateShown =
    privatePending && privatePending.basis === item.private ? privatePending.value : item.private
  const save = async (changes: VaultFileDetails) => {
    setError(null)
    try {
      await updateVaultFile(item.id, changes)
      refreshVault()
    } catch (e) {
      setPrivatePending(null)
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const commitYear = () => {
    const next = year.trim() ? Number(year.trim()) : null
    if (next !== (item.year ?? null)) void save({ year: next })
  }
  return (
    <section className="vault-section">
      <h3 className="vault-section-title">{t('vault.detail.settings')}</h3>
      <div className="vault-card">
        {item.kind === 'file' && (
          <label className="vault-card-row">
            <span>{t('vault.detail.year')}</span>
            <TextField
              className="vault-card-control vault-card-control--year"
              inputMode="numeric"
              placeholder={t('vault.detail.yearPlaceholder')}
              value={year}
              onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
              onBlur={commitYear}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
        )}
        <div className="vault-card-row">
          <span className="vault-card-text">
            <span>{t('vault.detail.private')}</span>
            <span className="vault-card-help">
              {t('vault.detail.privateHelp')}
              {item.kind === 'asset' && ` ${t('vault.detail.privateHelpAsset')}`}
            </span>
          </span>
          <Switch
            aria-label={t('vault.detail.private')}
            checked={privateShown}
            onChange={(e) => {
              setPrivatePending({ value: e.target.checked, basis: item.private })
              void save({ private: e.target.checked })
            }}
          />
        </div>
      </div>
      {error && <p className="vault-error">{error}</p>}
    </section>
  )
}

/** The user's own words about the item — shown once written, selectable so a number in it
 *  can be copied; written from Manage. */
export function NoteCard({ note }: { note: string }) {
  const tr = useT()
  return (
    <section className="vault-section">
      <h3 className="vault-section-title">{tr('vault.detail.note')}</h3>
      <p className="vault-note">{note}</p>
    </section>
  )
}

/** The item's tags — each shows everything that has it. */
export function TagsRow({ tags, onTag }: { tags: string[]; onTag?: (tag: string) => void }) {
  const tr = useT()
  return (
    <div className="vault-tags" role="group" aria-label={tr('vault.detail.tags')}>
      {tags.map((t) => (
        <button
          key={t}
          type="button"
          className="vault-tag"
          aria-label={tr('vault.detail.showTagged', { tag: t })}
          onClick={() => onTag?.(t)}
        >
          <span className="vault-tag-hash" aria-hidden="true">
            #
          </span>
          {t}
        </button>
      ))}
    </div>
  )
}

/** Rename, the note and the tags, then the removals this kind allows — each confirmed first. */
export function ManageCard({ item, onRemoved }: { item: VaultItem; onRemoved: () => void }) {
  const [action, setAction] = useState<ItemAction | null>(null)
  const t = useT()
  return (
    <section className="vault-section">
      <h3 className="vault-section-title">{t('vault.detail.manage')}</h3>
      <div className="vault-card">
        <button
          type="button"
          className="vault-card-row vault-card-btn"
          onClick={() => setAction('rename')}
        >
          <Pencil size={16} strokeWidth={1.7} aria-hidden="true" />
          <span>{t('vault.detail.rename')}</span>
        </button>
        <button
          type="button"
          className="vault-card-row vault-card-btn"
          onClick={() => setAction('note')}
        >
          <StickyNote size={16} strokeWidth={1.7} aria-hidden="true" />
          <span>{item.note ? t('vault.detail.editNote') : t('vault.detail.addNote')}</span>
        </button>
        <button
          type="button"
          className="vault-card-row vault-card-btn"
          onClick={() => setAction('tags')}
        >
          <Tags size={16} strokeWidth={1.7} aria-hidden="true" />
          <span>{item.tags?.length ? t('vault.detail.editTags') : t('vault.detail.addTags')}</span>
        </button>
        {removalActions(item).map((removal) => (
          <button
            key={removal.label}
            type="button"
            className={`vault-card-row vault-card-btn${removal.keeps ? '' : ' vault-card-btn--danger'}`}
            onClick={() => setAction(removal)}
          >
            {removal.keeps ? (
              <FolderMinus size={16} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              <Trash2 size={16} strokeWidth={1.7} aria-hidden="true" />
            )}
            <span>{removal.label}</span>
          </button>
        ))}
      </div>
      {action && (
        <ItemActionDialog
          item={item}
          action={action}
          onClose={() => setAction(null)}
          onRemoved={onRemoved}
        />
      )}
    </section>
  )
}
