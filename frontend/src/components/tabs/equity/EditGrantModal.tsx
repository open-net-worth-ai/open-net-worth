import { useEffect, useState } from 'react'
import type { Grant, GrantUpdate, TaxEvent } from '../../../types/equity'
import { Modal, FormField, TextField, Select, Stack, Cluster, Button, ErrorState } from '../../ui'
import { authFetch } from '../../../api/client'
import { ACCOUNTS_KEY, fetchJson } from '../../../hooks/serverState'
import { fetchCachedQuery } from '../../../state/queryCache'
import { useT } from '../../../i18n'

interface Props {
  grant: Grant
  onClose: () => void
  onDone: () => void
}

interface AccountLite {
  id: string
  name: string
  kind: string
}

const NEW_ACCOUNT_SENTINEL = '__new__'

/** Edits the mutable fields of an existing grant (instrument, type, and total_units are
 *  fixed at create time). Mirrors AddGrantModal's Advanced-section fields — everything
 *  the PATCH /api/equity/grants/{id} choke accepts. */
export function EditGrantModal({ grant, onClose, onDone }: Props) {
  const t = useT()
  const [grantDate, setGrantDate] = useState(grant.grant_date)
  const [grantPricePerUnit, setGrantPricePerUnit] = useState<number | null>(
    grant.grant_price_per_unit,
  )
  const [taxEvent, setTaxEvent] = useState<TaxEvent>(grant.tax_event)
  const [releaseRequired, setReleaseRequired] = useState(grant.release_required)
  const [note, setNote] = useState(grant.note)
  const [accountId, setAccountId] = useState(grant.account_id ?? '')
  const [newAccountName, setNewAccountName] = useState('')

  const [accounts, setAccounts] = useState<AccountLite[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetchCachedQuery<AccountLite[]>(ACCOUNTS_KEY, () => fetchJson<AccountLite[]>(ACCOUNTS_KEY))
      .then((data) => {
        if (!alive) return
        setAccounts(data.filter((a) => a.kind === 'asset'))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const accountChosen =
    (accountId !== '' && accountId !== NEW_ACCOUNT_SENTINEL) ||
    (accountId === NEW_ACCOUNT_SENTINEL && newAccountName.trim().length > 0)

  const isValid = grantDate.length === 10 && accountChosen

  async function handleSave() {
    if (!isValid || submitting) return
    setSubmitting(true)
    setError(null)

    const accountField: { account_id?: string; account_name?: string } =
      accountId === NEW_ACCOUNT_SENTINEL
        ? { account_name: newAccountName.trim() }
        : accountId !== grant.account_id
          ? { account_id: accountId }
          : {}

    const body: GrantUpdate = {
      grant_date: grantDate,
      tax_event: taxEvent,
      release_required: releaseRequired,
      note,
      ...accountField,
      ...(grantPricePerUnit != null ? { grant_price_per_unit: grantPricePerUnit } : {}),
    }

    try {
      const res = await authFetch(`/api/equity/grants/${grant.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}))
        throw new Error((detail as { detail?: string }).detail || `HTTP ${res.status}`)
      }
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('equity.editGrant.saveFailed'))
      setSubmitting(false)
    }
  }

  const footer = (
    <Cluster gap="--space-3" justify="between">
      <Button variant="secondary" onClick={onClose} disabled={submitting}>
        {t('equity.grantForm.cancel')}
      </Button>
      <Button variant="primary" onClick={handleSave} disabled={!isValid || submitting}>
        {submitting ? t('equity.grantForm.saving') : t('equity.editGrant.save')}
      </Button>
    </Cluster>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title={t('equity.editGrant.title', { symbol: grant.symbol })}
      size="lg"
      footer={footer}
    >
      <Stack gap="--space-4">
        <FormField label={t('equity.grantForm.grantDate')} htmlFor="edit-grant-date" required>
          <TextField
            id="edit-grant-date"
            type="date"
            value={grantDate}
            onChange={(e) => setGrantDate(e.target.value)}
          />
        </FormField>

        <FormField
          label={t('equity.grantForm.grantPrice')}
          htmlFor="edit-grant-price-per-unit"
          help={t('equity.grantForm.grantPriceHelp')}
        >
          <TextField
            id="edit-grant-price-per-unit"
            type="number"
            value={grantPricePerUnit ?? ''}
            min={0}
            step="any"
            onChange={(e) => {
              const v = parseFloat(e.target.value)
              setGrantPricePerUnit(isNaN(v) ? null : v)
            }}
          />
        </FormField>

        <FormField label={t('equity.grantForm.taxEvent')} htmlFor="edit-grant-tax-event" required>
          <Select
            id="edit-grant-tax-event"
            value={taxEvent}
            onChange={(e) => setTaxEvent(e.target.value as TaxEvent)}
            options={[
              { value: 'at_vest', label: t('equity.grantForm.taxAtVest') },
              { value: 'deferred', label: t('equity.grantForm.taxDeferred') },
            ]}
          />
        </FormField>

        <FormField
          label={t('equity.grantForm.shareDelivery')}
          htmlFor="edit-grant-release-required"
          help={t('equity.editGrant.shareDeliveryHelp')}
        >
          <Select
            id="edit-grant-release-required"
            value={releaseRequired ? 'delayed' : 'at_vest'}
            onChange={(e) => setReleaseRequired(e.target.value === 'delayed')}
            options={[
              { value: 'at_vest', label: t('equity.grantForm.sellableAtVest') },
              { value: 'delayed', label: t('equity.grantForm.deliveredLater') },
            ]}
          />
        </FormField>

        <FormField
          label={t('equity.grantForm.account')}
          htmlFor="edit-grant-account"
          required
          help={t('equity.grantForm.accountHelp')}
        >
          <Select
            id="edit-grant-account"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value)
              if (e.target.value !== NEW_ACCOUNT_SENTINEL) setNewAccountName('')
            }}
            options={[
              { value: '', label: t('equity.grantForm.selectAccount') },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
              { value: NEW_ACCOUNT_SENTINEL, label: t('equity.grantForm.newAccount') },
            ]}
          />
          {accountId === NEW_ACCOUNT_SENTINEL && (
            <TextField
              id="edit-grant-new-account-name"
              placeholder={t('equity.grantForm.newAccountPlaceholder')}
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              style={{ marginTop: 'var(--space-2)' }}
            />
          )}
        </FormField>

        <FormField label={t('equity.editGrant.note')} htmlFor="edit-grant-note">
          <TextField id="edit-grant-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>

        {error && <ErrorState message={error} />}
      </Stack>
    </Modal>
  )
}
