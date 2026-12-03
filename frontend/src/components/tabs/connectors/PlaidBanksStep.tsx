// Step ② of Plaid setup — the banks linked through this one Plaid connector. Each bank is its
// own Plaid Item: listed by name with its own Remove, and "Link another bank" adds one more
// (re-linking the same bank replaces its entry server-side). Link bank saves unsaved keys first
// (the caller's `onLink`).
import { useState } from 'react'
import { authFetch } from '../../../api/client'
import { emitDataChanged } from '../../../lucius/bus'
import { Button, Cluster, ConfirmDialog, Stack, Text, TextField } from '../../ui'
import { fDate } from '../../../utils/format'
import { SetupStep, type SetupStepState } from './SetupStep'
import type { PlaidLink } from './usePlaidLink'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

export interface PlaidBank {
  key: string
  /** The name shown: the user's own if they renamed it, else Plaid's. */
  institution_name: string
  /** Plaid's own name for the bank — shown beside a name the user chose. */
  provider_name?: string
  renamed?: boolean
  linked_at: string | null
  /** Plaid says this bank's sign-in must be renewed — offer Reconnect (update mode). */
  needs_reconnect?: boolean
}

export function PlaidBanksStep({
  banks,
  caution,
  state,
  link,
  keysEntered,
  saving,
  onLink,
  onChanged,
}: {
  banks: PlaidBank[]
  /** The last fetch failed for some banks (an expired login, say) — shown so it isn't silent. */
  caution?: string | null
  state: SetupStepState
  link: PlaidLink
  keysEntered: boolean
  saving: boolean
  onLink: () => void
  /** A bank left the list — re-read the status. */
  onChanged: () => void
}) {
  const t = useT()
  // Renew one linked bank in place (Plaid update mode) — same accounts, so every link survives.
  const renew = (b: PlaidBank, addAccounts: boolean) =>
    void link.start({ bank: b.key, addAccounts })
  const [removing, setRemoving] = useState<PlaidBank | null>(null)
  const [renaming, setRenaming] = useState<{ key: string; draft: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const any = banks.length > 0

  async function saveName(bank: PlaidBank, name: string) {
    setBusy(true)
    setError(null)
    try {
      const r = await authFetch(`/api/plaid/banks/${encodeURIComponent(bank.key)}/rename`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setError(d.detail || t('connectors.plaidBanksStep.renameFailed'))
        return
      }
      setRenaming(null)
      onChanged()
      emitDataChanged(['config'])
    } finally {
      setBusy(false)
    }
  }

  async function remove(bank: PlaidBank) {
    setBusy(true)
    setError(null)
    try {
      const r = await authFetch(`/api/plaid/banks/${encodeURIComponent(bank.key)}/remove`, {
        method: 'POST',
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        setError(d.detail || t('connectors.plaidBanksStep.removeFailed'))
        return
      }
      onChanged()
      emitDataChanged(['config'])
    } finally {
      setBusy(false)
      setRemoving(null)
    }
  }

  return (
    <SetupStep
      n={2}
      title={
        any ? t('connectors.plaidBanksStep.titleMany') : t('connectors.plaidBanksStep.titleOne')
      }
      state={state}
    >
      <Stack gap="--space-3">
        {any && (
          <ul className="plaid-banks" aria-label={t('connectors.plaidBanksStep.listLabel')}>
            {banks.map((b) => (
              <li key={b.key} className="plaid-bank">
                <div className="plaid-bank-main">
                  {renaming?.key === b.key ? (
                    <form
                      className="plaid-bank-rename"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void saveName(b, renaming.draft)
                      }}
                    >
                      <TextField
                        aria-label={t('connectors.plaidBanksStep.nameAria', {
                          name:
                            b.provider_name ||
                            b.institution_name ||
                            t('connectors.plaidBanksStep.thisBank'),
                        })}
                        value={renaming.draft}
                        placeholder={
                          b.provider_name || t('connectors.plaidBanksStep.namePlaceholder')
                        }
                        autoFocus
                        maxLength={80}
                        onChange={(e) => setRenaming({ key: b.key, draft: e.target.value })}
                        onKeyDown={(e) => e.key === 'Escape' && setRenaming(null)}
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        type="submit"
                        loading={busy}
                        aria-label={t('connectors.plaidBanksStep.saveName')}
                      >
                        {t('connectors.common.save')}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setRenaming(null)}>
                        {t('connectors.common.cancel')}
                      </Button>
                    </form>
                  ) : (
                    <span className="plaid-bank-name">
                      {b.institution_name || t('connectors.plaidBanksStep.unnamed')}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="plaid-bank-rename-btn"
                        aria-label={t('connectors.plaidBanksStep.renameAria', {
                          name: b.institution_name || t('connectors.plaidBanksStep.thisBank'),
                        })}
                        onClick={() => setRenaming({ key: b.key, draft: b.institution_name || '' })}
                      >
                        {t('connectors.plaidBanksStep.rename')}
                      </Button>
                    </span>
                  )}
                  {b.renamed && b.provider_name && renaming?.key !== b.key && (
                    <span className="plaid-bank-sub">
                      {t('connectors.plaidBanksStep.plaidCallsIt', { name: b.provider_name })}
                    </span>
                  )}
                  {b.needs_reconnect ? (
                    <span className="plaid-bank-sub plaid-bank-sub--warn">
                      {t('connectors.plaidBanksStep.signInExpired')}
                    </span>
                  ) : (
                    b.linked_at && (
                      <span className="plaid-bank-sub">
                        {t('connectors.plaidBanksStep.linkedOn', {
                          date: fDate(b.linked_at, 'short'),
                        })}
                      </span>
                    )
                  )}
                </div>
                {b.needs_reconnect ? (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={link.waiting || link.starting}
                    onClick={() => renew(b, false)}
                  >
                    {t('connectors.plaidBanksStep.reconnect')}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={link.waiting || link.starting}
                    aria-label={t('connectors.plaidBanksStep.addAccountsAria', {
                      name: b.institution_name || t('connectors.plaidBanksStep.thisBank'),
                    })}
                    onClick={() => renew(b, true)}
                  >
                    {t('connectors.plaidBanksStep.addAccounts')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="plaid-bank-remove"
                  aria-label={t('connectors.plaidBanksStep.removeAria', {
                    name: b.institution_name || t('connectors.plaidBanksStep.thisBank'),
                  })}
                  onClick={() => setRemoving(b)}
                >
                  {t('connectors.common.remove')}
                </Button>
              </li>
            ))}
          </ul>
        )}

        {caution && (
          <Text size="xs" tone="warn">
            <Trans
              k="connectors.plaidBanksStep.caution"
              values={{ caution, b: (c) => <strong>{c}</strong> }}
            />
          </Text>
        )}

        {link.waiting ? (
          <Cluster gap="--space-3" align="center" wrap>
            <Text size="xs" tone="muted">
              {t('connectors.plaidBanksStep.waiting')}
            </Text>
            <Button size="sm" variant="secondary" loading={link.checking} onClick={link.checkNow}>
              {t('connectors.plaidBanksStep.checkNow')}
            </Button>
          </Cluster>
        ) : (
          <>
            {!any && (
              <Text size="xs" tone="muted">
                {t('connectors.plaidBanksStep.signInHint')}
              </Text>
            )}
            {link.justLinked && (
              <Text size="xs" tone="good">
                {!link.renewed
                  ? t('connectors.plaidBanksStep.justLinked')
                  : link.renewedKind === 'accounts'
                    ? t('connectors.plaidBanksStep.updated', { name: link.renewed })
                    : t('connectors.plaidBanksStep.reconnected', { name: link.renewed })}
              </Text>
            )}
            <Cluster gap="--space-3" align="center" wrap>
              <Button
                size="sm"
                variant={any ? 'secondary' : 'primary'}
                loading={link.starting || saving}
                disabled={!keysEntered}
                onClick={onLink}
              >
                {any
                  ? t('connectors.plaidBanksStep.linkAnother')
                  : t('connectors.plaidBanksStep.linkBank')}
              </Button>
              {!keysEntered && (
                <Text size="xs" tone="faint">
                  {t('connectors.plaidBanksStep.keysFirst')}
                </Text>
              )}
            </Cluster>
          </>
        )}
        {(link.error || error) && (
          <Text size="xs" tone="bad">
            {link.error || error}
          </Text>
        )}
      </Stack>

      <ConfirmDialog
        data={
          removing && {
            title: t('connectors.plaidBanksStep.removeTitle', {
              name: removing.institution_name || t('connectors.plaidBanksStep.thisBank'),
            }),
            body: t('connectors.plaidBanksStep.removeBody'),
            confirmLabel: t('connectors.common.remove'),
            danger: true,
            confirmDisabled: busy,
          }
        }
        onConfirm={() => removing && void remove(removing)}
        onCancel={() => setRemoving(null)}
      />
    </SetupStep>
  )
}
