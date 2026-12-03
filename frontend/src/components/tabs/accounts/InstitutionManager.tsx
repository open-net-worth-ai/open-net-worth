import { useState } from 'react'
import { Button, ConfirmDialog, Modal, TextField } from '../../ui'
import { Pencil, Trash2 } from '../../../ui/icons'
import type { InstitutionOption } from './ds'
import { useT, type TFunction } from '../../../i18n'

export interface InstitutionDeleteResult {
  id: string
  unlinked_account_count: number
  unlinked_account_ids: string[]
}

interface InstitutionManagerProps {
  open: boolean
  institutions: InstitutionOption[]
  onClose: () => void
  onRename: (id: string, name: string) => Promise<InstitutionOption>
  onDelete: (id: string) => Promise<InstitutionDeleteResult>
  onRenamed?: (previous: InstitutionOption, renamed: InstitutionOption) => void
  onDeleted?: (result: InstitutionDeleteResult) => void
}

// "Checking, Savings" — WHICH accounts a rename or delete touches; the count alone when the
// names aren't known (an older server) or there are none.
function accountsLine(institution: InstitutionOption, t: TFunction): string {
  const names = institution.accountNames
  if (names && names.length > 0) return names.join(', ')
  return t('accounts.institutions.accountCount', { count: institution.accountCount })
}

export function InstitutionManager({
  open,
  institutions,
  onClose,
  onRename,
  onDelete,
  onRenamed,
  onDeleted,
}: InstitutionManagerProps) {
  const t = useT()
  const [editing, setEditing] = useState<InstitutionOption | null>(null)
  const [name, setName] = useState('')
  const [deleting, setDeleting] = useState<InstitutionOption | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const startRename = (institution: InstitutionOption) => {
    setEditing(institution)
    setName(institution.name)
    setError('')
  }
  const saveRename = async () => {
    if (!editing) return
    setBusy(true)
    setError('')
    try {
      const renamed = await onRename(editing.id, name)
      onRenamed?.(editing, renamed)
      setEditing(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('accounts.institutions.renameFailed'))
    } finally {
      setBusy(false)
    }
  }
  const confirmDelete = async () => {
    if (!deleting) return
    setBusy(true)
    setError('')
    try {
      const result = await onDelete(deleting.id)
      onDeleted?.(result)
      setDeleting(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('accounts.institutions.deleteFailed'))
      setDeleting(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal open={open} onClose={onClose} title={t('accounts.institutions.title')} size="md">
        <div className="acct-inst-manager">
          <p className="acct-inst-manager-copy">{t('accounts.institutions.intro')}</p>
          {error && (
            <p className="acct-inst-manager-error" role="alert">
              {error}
            </p>
          )}
          {institutions.length === 0 ? (
            <p className="acct-inst-manager-empty">{t('accounts.institutions.empty')}</p>
          ) : (
            <div className="acct-inst-manager-list">
              {institutions.map((institution) => (
                <div className="acct-inst-manager-row" key={institution.id}>
                  {editing?.id === institution.id ? (
                    <div className="acct-inst-manager-edit">
                      <TextField
                        aria-label={t('accounts.institutions.nameFor', { name: institution.name })}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoFocus
                      />
                      <div className="acct-inst-manager-actions">
                        <Button size="sm" onClick={() => void saveRename()} disabled={busy}>
                          {t('accounts.institutions.save')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditing(null)}
                          disabled={busy}
                        >
                          {t('accounts.institutions.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="acct-inst-manager-main">
                        <div className="acct-inst-manager-name">{institution.name}</div>
                        <div
                          className="acct-inst-manager-count"
                          title={institution.accountNames?.join(', ') || undefined}
                        >
                          {accountsLine(institution, t)}
                        </div>
                      </div>
                      <div className="acct-inst-manager-actions">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="acct-inst-manager-icon"
                          aria-label={t('accounts.institutions.renameNamed', {
                            name: institution.name,
                          })}
                          title={t('accounts.institutions.rename')}
                          onClick={() => startRename(institution)}
                        >
                          <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="acct-inst-manager-icon acct-inst-manager-delete"
                          aria-label={t('accounts.institutions.deleteNamed', {
                            name: institution.name,
                          })}
                          title={t('accounts.institutions.delete')}
                          onClick={() => setDeleting(institution)}
                        >
                          <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        data={
          deleting
            ? {
                title: t('accounts.institutions.confirmTitle', { name: deleting.name }),
                body: t('accounts.institutions.confirmBody', { count: deleting.accountCount }),
                confirmLabel: t('accounts.institutions.confirmLabel'),
                danger: true,
                confirmDisabled: busy,
              }
            : null
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  )
}
