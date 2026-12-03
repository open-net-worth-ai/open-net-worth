// The per-provider "Accounts" list — self-fetches GET /api/connectors/{provider}/accounts (not
// a shared read: it's per-provider, one caller) and reads the app's own account list through
// the shared `useAccounts` hook (RFC frontend-server-state-consolidation — the accounts
// collection endpoint is a SHARED read; a bare direct fetch of it here would re-fork the 19th
// caller the consolidation removed, which `sharedReadsInventory.test.ts` catches). Rows group by
// suggested type (ConnectorAccountRow): Add opens AccountModal prefilled, the row menu links an
// existing account, a linked row offers Unlink; once anything is linked, ConnectorNextStep says
// how transactions come in. Region 1.D of .claude/rfcs/connectors-as-data-sources-ui-spec.md.
import { useCallback, useEffect, useRef, useState } from 'react'
import { authFetch } from '../../../api/client'
import { useT } from '../../../i18n'
import { Stack, Text, EmptyState, ErrorState, Loading } from '../../ui'
import { useAccounts, type AccountLike } from '../../../hooks/serverState'
import { useDataVersion } from '../../../hooks/useDataVersion'
import { fromApiAccount } from '../accounts/data'
import AccountModal from '../accounts/AccountModal'
import { ConnectorAccountRow } from './ConnectorAccountRow'
import { ConnectorNextStep } from './ConnectorNextStep'
import { FileUnderBankFix } from './FileUnderBankFix'
import {
  bankInstitution,
  GONE_GROUP,
  groupRows,
  UNREAD_GROUP,
  prefillFor,
  type ProviderAccountRow,
} from './accountRows'
import type {
  Account,
  ApiAccount,
  ApiExternalId,
  AccountCreate,
  AccountUpdate,
} from '../accounts/types'
import { refreshBankSyncs } from '../automations/datasync/bankSync'
import { useHasBankSync } from '../automations/datasync/bankAutomate'

// `AccountLike`'s generic constraint needs its own explicit index signature (a plain
// `ApiAccount` fails useAccounts<ApiAccount>() — "Index signature for type 'string' is missing"
// — even though every one of its fields is structurally compatible); `extends AccountLike`
// inherits that signature so this component still gets the fields it actually reads.
interface AppAccountRow extends AccountLike {
  id: string
  name: string
  institution?: string | null
  external_ids?: ApiExternalId[]
}

interface ConnectorAccountsResponse {
  // Untyped beyond string — an unmapped value (a provider status this component doesn't yet
  // know) falls through to the generic error copy below, never a raw status string on screen.
  status: string
  provider_label: string
  accounts: ProviderAccountRow[]
}

const KNOWN_NON_ERROR_STATUSES = new Set([
  'ok',
  'not_configured',
  'disabled',
  'auth_error',
  'reconnect_needed',
  'rate_limited',
  'connect_error',
])

export function ConnectorAccountsList({
  provider,
  providerLabel,
  embedded = false,
  notConfiguredText,
  onCounts,
}: {
  provider: string
  providerLabel: string
  /** Inside a setup step whose own title names the list — drop the "Accounts" heading, and
   *  leave "bring in transactions" to the parent's own step (it gets the counts via onCounts). */
  embedded?: boolean
  /** How many accounts are linked, of how many, and whether the provider answered. */
  onCounts?: (counts: { linked: number; total: number; live: boolean }) => void
  /** What to say while the provider isn't set up (default: add your credentials above). */
  notConfiguredText?: { title: string; body: string }
}) {
  const t = useT()
  const [data, setData] = useState<ConnectorAccountsResponse | null>(null)
  const hasSync = useHasBankSync(provider)
  const [loadErr, setLoadErr] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionErr, setActionErr] = useState<string | null>(null)
  const [creatingFor, setCreatingFor] = useState<ProviderAccountRow | null>(null)
  // The shared cached read — never a direct fetch of the bare endpoint here (see the file
  // banner). `refresh()` re-fires it after a link/unlink/create so this list's own account
  // options and every OTHER consumer of the shared cache pick up the change together.
  const { data: appAccountsData, refresh: refreshAppAccounts } = useAccounts<AppAccountRow>()
  const appAccounts = appAccountsData ?? []

  // Re-read whenever data changes anywhere (a sync, Lucius, another tab). The old list stays
  // on screen until the new one arrives, so a re-read never flickers the Link dialog.
  const dataVersion = useDataVersion('*')
  const load = useCallback(() => {
    authFetch(`/api/connectors/${provider}/accounts`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body: ConnectorAccountsResponse) => {
        setLoadErr(false)
        setData(body)
      })
      .catch(() => setLoadErr(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dataVersion is the re-read trigger
  }, [provider, dataVersion])

  useEffect(load, [load])

  async function putExternalIds(
    accountId: string,
    // `institution` is read once, server-side, to fill an EMPTY account institution at link
    // time (services.accounts._link_fill) — never stored on the link, never overwriting.
    externalIds: Array<{
      source: string
      ref: string
      name: string
      mask: string
      institution?: string
    }>,
  ) {
    const res = await authFetch(`/api/accounts/${accountId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ external_ids: externalIds }),
    })
    if (!res.ok) throw new Error()
    // The connector page's sync line reads which accounts are linked: show it the moment one
    // is. Not inside the bank sync's own Link dialog (`embedded`): that page re-reads when the
    // dialog closes, and re-read under it, it re-laid itself out and shut the dialog mid-use.
    if (!embedded) refreshBankSyncs()
  }

  // Names of accounts created here, until the shared account list refreshes with them.
  const [newNames, setNewNames] = useState<Record<string, string>>({})

  /** Show a link change the moment the write succeeds. The re-fetch behind it asks the provider
   *  for live balances, which can take a couple of seconds; the row must not wait on that. */
  function showLinked(providerAccountId: string, accountId: string | null) {
    setData(
      (d) =>
        d && {
          ...d,
          accounts: d.accounts.map((a) =>
            a.provider_account_id === providerAccountId
              ? { ...a, linked_account_id: accountId }
              : a,
          ),
        },
    )
  }

  // The institution a new or newly linked account at this row's bank should go under.
  const institutionFor = (row: ProviderAccountRow) =>
    bankInstitution(row, data?.accounts ?? [], appAccounts, providerLabel) || row.institution || ''

  async function link(row: ProviderAccountRow, accountId: string) {
    const acct = appAccounts.find((a) => a.id === accountId)
    if (!acct) return
    setBusyId(row.provider_account_id)
    setActionErr(null)
    try {
      await putExternalIds(accountId, [
        ...(acct.external_ids ?? []),
        {
          source: provider,
          ref: row.provider_account_id,
          name: row.name,
          mask: row.mask,
          ...(institutionFor(row) ? { institution: institutionFor(row) } : {}),
        },
      ])
      showLinked(row.provider_account_id, accountId)
      load()
      void refreshAppAccounts()
    } catch {
      setActionErr(t('connectors.connectorAccountsList.linkFailed'))
    } finally {
      setBusyId(null)
    }
  }

  async function unlink(row: ProviderAccountRow) {
    if (!row.linked_account_id) return
    const acct = appAccounts.find((a) => a.id === row.linked_account_id)
    if (!acct) {
      // The app account list hasn't loaded yet — refuse rather than PUT a guessed-empty
      // external_ids array, which would wipe out every OTHER link this account holds.
      setActionErr(t('connectors.connectorAccountsList.stillLoading'))
      return
    }
    setBusyId(row.provider_account_id)
    setActionErr(null)
    try {
      await putExternalIds(
        row.linked_account_id,
        (acct.external_ids ?? []).filter(
          (e) => !(e.source === provider && e.ref === row.provider_account_id),
        ),
      )
      showLinked(row.provider_account_id, null)
      load()
      void refreshAppAccounts()
    } catch {
      setActionErr(t('connectors.connectorAccountsList.unlinkFailed'))
    } finally {
      setBusyId(null)
    }
  }

  async function createAndLink(form: AccountCreate | AccountUpdate): Promise<Account> {
    const res = await authFetch('/api/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    if (!res.ok) throw new Error(await res.text())
    const raw: ApiAccount = await res.json()
    const acct = fromApiAccount(raw)
    // A brand-new account holds no external_ids yet — link directly rather than through
    // `link()`, which looks the account up in `appAccounts` state that hasn't been
    // refreshed with this just-created row yet.
    if (creatingFor) {
      try {
        await putExternalIds(acct.id, [
          {
            source: provider,
            ref: creatingFor.provider_account_id,
            name: creatingFor.name,
            mask: creatingFor.mask,
          },
        ])
        setNewNames((n) => ({ ...n, [acct.id]: acct.name }))
        showLinked(creatingFor.provider_account_id, acct.id)
      } catch {
        setActionErr(t('connectors.connectorAccountsList.createdNotLinked'))
      }
    }
    setCreatingFor(null)
    load()
    void refreshAppAccounts()
    return acct
  }

  function linkedName(accountId: string | null): string {
    if (!accountId) return ''
    return (
      appAccounts.find((a) => a.id === accountId)?.name ??
      newNames[accountId] ??
      t('connectors.connectorAccountsList.thatAccount')
    )
  }

  const linkedCount = data?.accounts.filter((a) => a.linked_account_id).length ?? 0
  // The provider answered: its accounts are live. Anything else (removed, paused, failing) means
  // the rows below are only the links left on your accounts — nothing syncs through them.
  const live = data?.status === 'ok'
  const total = data?.accounts.length ?? 0
  // Report only when the counts CHANGE — the callback itself may be a fresh closure each
  // render, and depending on it would re-fire (and re-render the parent) forever.
  const onCountsRef = useRef(onCounts)
  useEffect(() => {
    onCountsRef.current = onCounts
  })
  useEffect(() => {
    onCountsRef.current?.({ linked: linkedCount, total, live })
  }, [linkedCount, total, live])
  // Link offers only accounts with no link from THIS connector yet: one account per bank
  // account (owner, 2026-11-14 — two bank accounts in one book account mix their money, and
  // the server refuses it). An account linked through another connector is still offered.
  const pickAccounts = appAccounts
    .filter((a) => !(a.external_ids ?? []).some((e) => e.source === provider))
    .map((a) => fromApiAccount(a as unknown as ApiAccount))

  return (
    <Stack gap="--space-3">
      <div className="conn-acct-head">
        {!embedded && (
          <Text size="sm" tone="ink" weight={600}>
            {t('connectors.connectorAccountsList.heading')}
          </Text>
        )}
        {live && data.accounts.length > 0 && (
          <Text size="xs" tone="faint">
            {t('connectors.connectorAccountsList.addedCount', {
              linked: linkedCount,
              total: data.accounts.length,
            })}
          </Text>
        )}
      </div>
      {live && data.accounts.length > 0 && linkedCount < data.accounts.length && (
        <Text size="xs" tone="muted">
          {t('connectors.connectorAccountsList.addHint')}{' '}
          {hasSync
            ? t('connectors.connectorAccountsList.importHintSync')
            : t('connectors.connectorAccountsList.importHintLucius')}
        </Text>
      )}
      {!data && !loadErr && <Loading label={t('connectors.connectorAccountsList.loading')} />}
      {loadErr && (
        <ErrorState message={t('connectors.connectorAccountsList.loadFailed')} onRetry={load} />
      )}
      {data && data.status === 'ok' && data.accounts.length === 0 && (
        <EmptyState
          title={t('connectors.connectorAccountsList.emptyTitle')}
          body={t('connectors.connectorAccountsList.emptyBody')}
        />
      )}
      {data && data.status === 'not_configured' && (
        <EmptyState
          title={notConfiguredText?.title ?? t('connectors.connectorAccountsList.notSetUpTitle')}
          body={
            notConfiguredText?.body ??
            t('connectors.connectorAccountsList.notSetUpBody', { provider: providerLabel })
          }
        />
      )}
      {data && data.status === 'disabled' && (
        <EmptyState
          title={t('connectors.connectorAccountsList.pausedTitle')}
          body={t('connectors.connectorAccountsList.pausedBody', { provider: providerLabel })}
        />
      )}
      {data && data.status === 'reconnect_needed' && (
        <ErrorState
          message={t('connectors.connectorAccountsList.reconnectNeeded')}
          onRetry={load}
        />
      )}
      {data && data.status === 'auth_error' && (
        <ErrorState
          message={t('connectors.connectorAccountsList.authError', { provider: providerLabel })}
          onRetry={load}
        />
      )}
      {data && data.status === 'rate_limited' && (
        <ErrorState
          message={t('connectors.connectorAccountsList.rateLimited', { provider: providerLabel })}
          onRetry={load}
        />
      )}
      {data && data.status === 'connect_error' && (
        <ErrorState
          message={t('connectors.connectorAccountsList.connectError', { provider: providerLabel })}
          onRetry={load}
        />
      )}
      {data && !KNOWN_NON_ERROR_STATUSES.has(data.status) && (
        <ErrorState
          message={t('connectors.connectorAccountsList.loadFailedFor', { provider: providerLabel })}
          onRetry={load}
        />
      )}
      {/* Independent of `status`: the backend unions in every already-linked account (by
          `Account.external_ids`) even when the provider itself is unreachable/paused/never
          configured (connector_fetch.provider_accounts — "a linked account never vanishes
          from the picker just because the live call couldn't run"). The status banners above
          explain why live options/balances may be missing; they must not also hide a link a
          user already made. */}
      {data && data.status === 'not_configured' && linkedCount > 0 && (
        <Text size="xs" tone="muted">
          {t('connectors.connectorAccountsList.leftOver', {
            provider: providerLabel,
            count: linkedCount,
          })}
        </Text>
      )}
      {data && data.accounts.length > 0 && (
        <div className="conn-acct-list">
          {groupRows(data.accounts).map((group) => (
            <section
              key={group.key}
              className="conn-acct-group"
              aria-label={group.labelKey ? t(group.labelKey) : undefined}
            >
              {group.labelKey && <h4 className="conn-acct-group-label">{t(group.labelKey)}</h4>}
              {group.key === GONE_GROUP && (
                <Text size="xs" tone="muted">
                  {t('connectors.connectorAccountsList.goneHint')}
                </Text>
              )}
              {group.key === UNREAD_GROUP && (
                <Text size="xs" tone="muted">
                  {t('connectors.connectorAccountsList.unreadHint')}
                </Text>
              )}
              {group.rows.map((row) => (
                <ConnectorAccountRow
                  key={row.provider_account_id}
                  row={row}
                  linkedName={linkedName(row.linked_account_id)}
                  accounts={pickAccounts}
                  live={live}
                  busy={busyId === row.provider_account_id}
                  onAdd={() => setCreatingFor(row)}
                  onLink={(accountId) => void link(row, accountId)}
                  onUnlink={() => void unlink(row)}
                />
              ))}
            </section>
          ))}
        </div>
      )}
      {live && data && (
        <FileUnderBankFix
          rows={data.accounts}
          accounts={appAccounts}
          providerLabel={providerLabel}
          onFixed={() => {
            load()
            void refreshAppAccounts()
          }}
        />
      )}
      {live && !embedded && (
        <ConnectorNextStep
          provider={provider}
          providerLabel={providerLabel}
          linkedCount={linkedCount}
          unlinkedCount={data.accounts.length - linkedCount}
        />
      )}
      {actionErr && (
        <Text size="xs" tone="bad">
          {actionErr}
        </Text>
      )}
      <AccountModal
        open={creatingFor !== null}
        mode="add"
        institutions={
          [...new Set(appAccounts.map((a) => a.institution).filter(Boolean))].sort() as string[]
        }
        prefill={creatingFor ? prefillFor(creatingFor, institutionFor(creatingFor)) : undefined}
        onClose={() => setCreatingFor(null)}
        onSave={createAndLink}
      />
    </Stack>
  )
}
