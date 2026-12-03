import { useState } from 'react'
import { invalidateQueryCache } from '../../../../state/queryCache'
import { fDate, fScheduleWhen, getBaseCurrency, timeAgo } from '../../../../utils/format'
import { fCur } from '../../accounts/format'
import { Button, Checkbox, ConfirmDialog, Modal } from '../../../ui'
import { useNavigate } from '@tanstack/react-router'
import { Clock3, Plus, Wallet } from 'lucide-react'
import { ConnectorAccountsList } from '../../connectors/ConnectorAccountsList'
import { ConnectorPanel } from '../../connectors/ConnectorPanel'
import { useConnectors } from '../../connectors/useConnectors'
import { connectorLogo } from '../../connectors/logos'
import { SettingMenu } from './SyncBlocks'
import { bankSyncSend, type BankSyncAccount, type BankSyncStatus } from './bankSync'
import { everyLabel, type Act } from './bankSyncHelpers'
import { readState, SIGN_IN, STOPPED } from './bankSyncMarks'
import { t as translate, useT } from '../../../../i18n'

// Pieces the bank sync's setup steps and its status panel share (ADR 2026-11-13).

export function ActionError({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <div className="a3-action-error" role="alert">
      {error}
    </div>
  )
}

/** One card per bank — one connector can hold several (Enable Banking, GoCardless), and an
 *  account's own name doesn't say which: the bank and how it stands on top, then two labelled
 *  columns, the bank's account (with its Sync box) and the account in your book it books into.
 *  Both are always shown: one added from the connector has the same name, and a row naming it
 *  once left no telling which side was which. */
export function AccountBoxes({
  status,
  busy,
  act,
}: {
  status: BankSyncStatus
  busy: string | null
  act: Act
}) {
  const t = useT()
  const navigate = useNavigate()
  const p = status.provider
  const banks = new Map<string, BankSyncAccount[]>()
  for (const a of status.accounts ?? []) {
    const bank = a.bank || t('automations.datasync.parts.otherBank')
    banks.set(bank, [...(banks.get(bank) ?? []), a])
  }
  return (
    <div className="bs-banks">
      {[...banks].map(([bank, accounts]) => (
        <section
          key={bank}
          className="bs-bank"
          role="group"
          aria-label={t('automations.datasync.parts.bankAria', { bank })}
        >
          <header className="bs-bank-head">
            <span className="bs-bank-name">{bank}</span>
            <BankStatus status={status} accounts={accounts} />
          </header>
          <div className="bs-acct bs-acct-cols" aria-hidden="true">
            <span>{t('automations.datasync.parts.atBank')}</span>
            <span>{t('automations.datasync.parts.inBook')}</span>
          </div>
          <ul className="bs-bank-accts">
            {accounts.map((a) => (
              <li key={a.account_id} className="bs-acct">
                <Checkbox
                  id={`bs-${p}-${a.account_id}`}
                  label={
                    <>
                      <span className="bs-acct-nm" title={a.bank_name || a.name}>
                        {a.bank_name || a.name}
                      </span>
                      {a.mask && <span className="bs-acct-mask">{`•••${a.mask}`}</span>}
                    </>
                  }
                  description={syncLine(a, status.daily_reads) || undefined}
                  checked={a.sync}
                  disabled={busy !== null}
                  onChange={() =>
                    void act('account', () =>
                      bankSyncSend(`/${p}/accounts/${a.account_id}`, 'PUT', { sync: !a.sync }),
                    )
                  }
                />
                <div className="bs-acct-side">
                  <button
                    type="button"
                    className="bs-acct-book"
                    title={t('automations.datasync.parts.openInAccounts')}
                    onClick={() =>
                      void navigate({
                        to: '/accounts',
                        search: { account: a.account_id } as never,
                      } as never)
                    }
                  >
                    <Wallet size={13} aria-hidden="true" />
                    {a.name}
                    {a.last_four && <span className="bs-acct-mask">{`•••${a.last_four}`}</span>}
                  </button>
                  {a.balance_state === 'differs' && (
                    <BalanceGap account={a} status={status} busy={busy} act={act} />
                  )}
                  {a.balance_state === 'needs_limit' && (
                    <button
                      type="button"
                      className="bs-gap"
                      title={t('automations.datasync.parts.needsLimitHelp')}
                      onClick={() =>
                        void navigate({
                          to: '/accounts',
                          search: { account: a.account_id } as never,
                        } as never)
                      }
                    >
                      {t('automations.datasync.parts.needsLimit')}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function syncLine(a: BankSyncAccount, daily: number | null): string {
  if (!a.sync) return translate('automations.datasync.parts.notSynced')
  if (daily === null || a.reads_left === null) return ''
  // The count is noise until it runs out; then it says why Sync now is waiting.
  if (a.reads_left > 0) return ''
  return a.next_read_at
    ? translate('automations.datasync.parts.noReadsNext', { when: fScheduleWhen(a.next_read_at) })
    : translate('automations.datasync.parts.noReadsToday')
}

/** Link the bank's accounts without leaving the sync's page: the connector page's own account
 *  list (Add as a new account, or link one you have) in a dialog. Closing it re-reads the sync,
 *  so a newly linked account appears with its Sync box ticked. */
export function LinkAccountsButton({
  status,
  primary = false,
}: {
  status: BankSyncStatus
  primary?: boolean
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const close = () => {
    setOpen(false)
    invalidateQueryCache((key) => key.startsWith('/api/bank-sync'))
  }
  return (
    <>
      {primary ? (
        <div>
          <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
            {t('automations.datasync.parts.linkAccounts')}
          </Button>
        </div>
      ) : (
        <div>
          <Button
            size="sm"
            variant="ghost"
            iconLeft={<Plus size={13} aria-hidden="true" />}
            onClick={() => setOpen(true)}
          >
            {t('automations.datasync.parts.linkAccounts')}
          </Button>
        </div>
      )}
      {open && (
        <Modal
          open
          size="lg"
          title={t('automations.datasync.parts.linkTitle', { name: status.label })}
          subtitle={t('automations.datasync.parts.linkSubtitle')}
          onClose={close}
          footer={
            <Button size="sm" variant="primary" onClick={close}>
              {t('automations.datasync.parts.done')}
            </Button>
          }
        >
          <ConnectorAccountsList provider={status.provider} providerLabel={status.label} embedded />
        </Modal>
      )}
    </>
  )
}

/** How often the sync runs, as the budget apps' Schedule reads: the value, opening the choices
 *  this bank allows. */
export function ScheduleMenu({
  status,
  busy,
  act,
}: {
  status: BankSyncStatus
  busy: string | null
  act: Act
}) {
  const t = useT()
  return (
    <SettingMenu
      label={t('automations.datasync.howOften')}
      icon={<Clock3 size={14} aria-hidden="true" />}
      value={String(status.interval_hours)}
      options={(status.intervals ?? [status.interval_hours]).map((h) => ({
        value: String(h),
        label: everyLabel(h),
      }))}
      disabled={busy !== null}
      onPick={(h) =>
        void act('schedule', () =>
          bankSyncSend(`/${status.provider}/schedule`, 'PUT', { interval_hours: Number(h) }),
        )
      }
    />
  )
}

/** The provider's mark on the white plate every brand logo gets (the budget apps' `a3-mark`),
 *  or nothing when it has none or the file fails. Decorative: its name is always beside it.
 *  `size`: `lg` for the page's title, `xs` inline beside a card's name. */
const MARK_CLASS = { lg: 'a3-mark bs-mark-lg', md: 'a3-mark', xs: 'a3-mark bs-mark-xs' }

export function BankLogo({ provider, size }: { provider: string; size?: 'lg' | 'xs' }) {
  const src = connectorLogo(provider)
  const [broken, setBroken] = useState(false)
  if (!src || broken) return null
  return (
    <span className={MARK_CLASS[size ?? 'md']} aria-hidden="true">
      <img className="a3-mark-logo" src={src} alt="" onError={() => setBroken(true)} />
    </span>
  )
}

/** The page's title: the provider's mark, its name, and what the page does. */
export function BankSyncTitle({ provider, label }: { provider: string; label: string }) {
  const t = useT()
  return (
    <div className="a3-detail-title bs-title">
      <BankLogo provider={provider} size="lg" />
      <div>
        <h1>{label}</h1>
        <div className="a3-detail-sub">{t('automations.datasync.bankBlurb')}</div>
      </div>
    </div>
  )
}

/** The connector's own setup panel, opened in place as the budget apps' page does ("Connect
 *  YNAB…"): connecting a bank, renewing its access, reconnecting it all live there. Closing it
 *  re-reads the sync. `link`: a text button inside a line, not a primary button. */
export function ConnectorSetupButton({
  status,
  label,
  link = false,
}: {
  status: BankSyncStatus
  label: string
  link?: boolean
}) {
  useConnectors() // warm the connector list, so the panel opens at once
  const [open, setOpen] = useState(false)
  return (
    <>
      {link ? (
        <button type="button" className="a3-linkbtn" onClick={() => setOpen(true)}>
          {label}
        </button>
      ) : (
        <div>
          <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
            {label}
          </Button>
        </div>
      )}
      {open && (
        <ConnectorPanel
          connectorId={status.provider}
          configureOnOpen
          onClose={() => {
            setOpen(false)
            invalidateQueryCache((key) => key.startsWith('/api/bank-sync'))
          }}
        />
      )}
    </>
  )
}

const PILL = {
  ok: 'bs-pill',
  warn: 'bs-pill bs-pill-warn',
  bad: 'bs-pill bs-pill-bad',
} as const

/** How a bank stands, top right of its card: a coloured dot and a few words — and, when
 *  something needs you, the one button that fixes it. */
function BankStatus({ status, accounts }: { status: BankSyncStatus; accounts: BankSyncAccount[] }) {
  const t = useT()
  const ended = accounts.some((a) => a.access_ended)
  const ends = accounts
    .map((a) => a.access_ends_at)
    .filter((d): d is string => !!d)
    .sort()[0]
  const soon = accounts.some((a) => a.access_renew_soon)
  // THIS bank's accounts' last reads — never another bank's on the same connector.
  const reads = accounts.filter((a) => a.sync).map((a) => readState(status, a))
  const signIn = reads.some((r) => r.status && SIGN_IN.has(r.status))
  const gone = reads.some((r) => r.status === 'account_gone')
  const failed = reads.find((r) => r.status && STOPPED.has(r.status))
  const lastFailed = !ended && !signIn && !gone && !!failed
  const renew = t('automations.datasync.parts.renew')
  const problem: [keyof typeof PILL, string, string] | null = ended
    ? ['bad', t('automations.datasync.parts.accessEnded'), renew]
    : signIn
      ? [
          'bad',
          t('automations.datasync.parts.signInNeeded'),
          t('automations.datasync.parts.reconnect'),
        ]
      : gone
        ? [
            'bad',
            t('automations.datasync.parts.accountGone'),
            t('automations.datasync.parts.relink'),
          ]
        : failed
          ? ['bad', t('automations.datasync.parts.lastFailed'), '']
          : soon
            ? ['warn', t('automations.datasync.parts.accessEnds', { date: fDate(ends!) }), renew]
            : null
  const until = ends
    ? t('automations.datasync.parts.accessUntil', { date: fDate(ends) })
    : undefined
  if (problem)
    return (
      <span className="bs-bank-status">
        <span
          className={PILL[problem[0]]}
          title={lastFailed || gone ? (failed?.error ?? undefined) : until}
        >
          <span className="bs-dot" aria-hidden="true" />
          {problem[1]}
        </span>
        {problem[2] && <ConnectorSetupButton status={status} label={problem[2]} link />}
      </span>
    )
  // Nothing to say before the first sync: a grey "not synced yet" only raised a question.
  const run = status.last_run
  if (!status.running && !run) return null
  const text = status.running
    ? t('automations.datasync.syncingNow')
    : t('automations.datasync.parts.syncedAgo', {
        ago: syncedAgo(run!.finished_at || run!.started_at),
      })
  return (
    <span className="bs-bank-status">
      <span className={PILL.ok} title={until}>
        <span className="bs-dot" aria-hidden="true" />
        {text}
      </span>
    </span>
  )
}

/** "just now" for the first minute, where timeAgo reads "0s ago". */
function syncedAgo(iso: string): string {
  const ago = timeAgo(iso)
  return /^\d+s ago$/.test(ago) ? translate('automations.datasync.mark.justNow') : ago
}

/** The account's book disagrees with its bank: a small pill saying by how much; clicking it
 *  shows both figures and the one fix, which moves the Starting Balance so the cleared balance
 *  is the bank's. Never applied without that click. */
function BalanceGap({
  account: a,
  status,
  busy,
  act,
}: {
  account: BankSyncAccount
  status: BankSyncStatus
  busy: string | null
  act: Act
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const money = (n: number) => fCur(n, a.currency || getBaseCurrency(), { cents: true })
  const bank = a.bank_balance ?? 0
  const book = a.cleared_balance ?? 0
  return (
    <>
      <button
        type="button"
        className="bs-gap"
        disabled={busy !== null}
        title={t('automations.datasync.parts.gapTitle', { bank: money(bank), book: money(book) })}
        onClick={() => setOpen(true)}
      >
        {t('automations.datasync.parts.offBy', { amount: money(Math.abs(bank - book)) })}
      </button>
      <ConfirmDialog
        data={
          open
            ? {
                title: t('automations.datasync.parts.matchTitle'),
                body: t('automations.datasync.parts.matchBody', {
                  bank: money(bank),
                  book: money(book),
                  move: money(bank - book),
                }),
                confirmLabel: t('automations.datasync.parts.matchConfirm'),
              }
            : null
        }
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false)
          void act('balance', () =>
            bankSyncSend(`/${status.provider}/accounts/${a.account_id}/use-bank-balance`, 'POST'),
          )
        }}
      />
    </>
  )
}
