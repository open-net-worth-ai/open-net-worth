/**
 * AccountHeader.tsx — Single-account header: name/badges + action bar +
 * Cleared+Uncleared=Working balance card + credit-card due alert +
 * inline ReconcilePopover.
 *
 * Presentational. Port of prototype/accounts/main.jsx AccountHeader +
 * app.jsx ReconcilePopover.
 */

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from '@tanstack/react-router'
import { useChatComposerOptional } from '../../../state/chatComposer'
import { StatementViewer, StatementsModal } from './StatementsSection'
import { Button, FormField, TextField } from '../../ui'
import { LinkBankAccountDialog } from './LinkBankAccountDialog'
import { BalanceTermsInfo } from './BalanceTermsInfo'
import { Spark } from '../../../lucius/identity'
import {
  Archive,
  ChevronRight,
  CircleCheck,
  ClockAlert,
  Download,
  FileText,
  Landmark,
  Link2,
  MoreHorizontal,
  Pencil,
  SquarePen,
  Tags,
  Trash2,
  Upload,
  User,
} from '../../../ui/icons'
import type { Account, LinkStatus } from './types'
import { fCur } from './data'
import { ReviewStrip, TxnCount } from './ReviewStrip'
import { AccountValueCard, AccountValueFooter, AccountValueNotice } from './AccountValuePanels'
import { isWaiting } from './valuation'
import { typeLabel } from './categories'
import { fDate } from '../../../utils/format'
import { daysSinceReconcile, isReconcileOverdue } from './reconcileCadence'
import { useT } from '../../../i18n'
import { Trans } from '../../../i18n/Trans'

type MenuIconName =
  | 'payees'
  | 'categories'
  | 'institutions'
  | 'import'
  | 'edit'
  | 'statements'
  | 'export'
  | 'archive'
  | 'delete'
  | 'link'

function MenuIcon({ name }: { name: MenuIconName }) {
  const common = { size: 16, strokeWidth: 1.75, 'aria-hidden': true }
  switch (name) {
    case 'payees':
      return <User {...common} />
    case 'categories':
      return <Tags {...common} />
    case 'institutions':
      return <Landmark {...common} />
    case 'import':
      return <Upload {...common} />
    case 'edit':
      return <Pencil {...common} />
    case 'statements':
      return <FileText {...common} />
    case 'export':
      return <Download {...common} />
    case 'archive':
      return <Archive {...common} />
    case 'delete':
      return <Trash2 {...common} />
    case 'link':
      return <Link2 {...common} />
  }
}

function AccountMenuItem({
  icon,
  children,
  danger = false,
  className,
  onClick,
}: {
  icon: MenuIconName
  children: ReactNode
  danger?: boolean
  className?: string
  onClick: () => void
}) {
  return (
    <button
      className={[className, danger ? 'danger' : ''].filter(Boolean).join(' ')}
      onClick={onClick}
    >
      <span className="acct-menu-icon">
        <MenuIcon name={icon} />
      </span>
      <span>{children}</span>
    </button>
  )
}

function ImportStatementButton({ title, onClick }: { title: string; onClick: () => void }) {
  const t = useT()
  return (
    <Button
      size="sm"
      variant="primary"
      className="acct-import-btn"
      aria-label={t('accounts.accountHeader.importStatement')}
      title={title}
      iconLeft={<Upload size={16} strokeWidth={1.75} aria-hidden="true" />}
      onClick={onClick}
    >
      <span className="acct-import-label">{t('accounts.accountHeader.importStatement')}</span>
    </Button>
  )
}

// ── Due info (credit cards) ───────────────────────────────────────────────────

export interface DueInfo {
  /** Remaining unpaid amount from the last CLOSED statement — always >= 0 (never the raw,
   *  possibly-negative live account balance, and never includes new post-payment spending). */
  amountDue: number
  currency: string
  days: number
  closeDays: number | null
  /** True when a payment was received but it didn't cover the full statement balance. */
  partial: boolean
  /** "statement" when the due date/amount are the PRINTED figures off an imported statement
   *  (overriding the day-of-month estimate); "config" when estimated. */
  source?: 'statement' | 'config'
  /** Printed minimum payment, when the statement carries one. */
  minPayment?: number | null
  /** The statement record behind the printed figures — links to the original file. */
  statementId?: string | null
  /** Total payments received since the statement closed (partial-payment display). */
  paidAmount?: number | null
  /** The full statement balance (amountDue is the REMAINING part after payments). */
  totalDue?: number | null
  /** ISO due date — feeds the "Remind me" prefill. */
  dueDate?: string | null
  /** Fully paid — the banner turns into a congratulation instead of a warning. */
  settled?: boolean
  /** Printed statement period — labels the statement chip ("statement 06-03 → 07-01"). */
  periodStart?: string | null
  periodEnd?: string | null
  /** A newer cycle closed but its statement isn't imported yet — the figures are that
   *  cycle's ledger ESTIMATE; the banner nudges to import it (never a congrats). */
  missingForCycle?: boolean
  /** ISO close date of the cycle whose statement is missing. */
  missingCloseDate?: string | null
}

// ── Account stats footer ──────────────────────────────────────────────────────

export interface AccountStats {
  count: number
  review: number
}

// ── Reconcile Popover ─────────────────────────────────────────────────────────

interface ReconcilePopoverProps {
  account: Account
  onReconcile: (account: Account, realBalance: number) => void
  /** A Brokerage total account reconciles its TOTAL (ADR 2026-11-10), with the source named
   *  beside it; `onReconcile` then receives the total. */
  figure?: number
  askNote?: string
  inputNote?: string
}

/** Lives on the "Reconciled …" line under the balance — the action beside the status it
 *  changes, at every width (owner, 2026-10-26), instead of a header button + ⋯ menu entry. */
function ReconcilePopover({
  account,
  onReconcile,
  figure,
  askNote,
  inputNote,
}: ReconcilePopoverProps) {
  const t = useT()
  const asked = figure ?? account.clearedBalance
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'ask' | 'input'>('ask')
  const [val, setVal] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  })

  function close() {
    setOpen(false)
    setMode('ask')
    setVal('')
  }

  const real = parseFloat(val)
  const has = !Number.isNaN(real)
  // Reconcile diffs against the CLEARED balance (the backend default) — uncleared charges are
  // not yet on the statement, so they are neither asked about nor adjusted away.
  const diff = has ? Math.round((real - asked) * 100) / 100 : 0

  return (
    <div className="acct-pop-wrap acct-pop-wrap--line" ref={ref}>
      <button
        type="button"
        className="acct-recon-action as-btn"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {t('accounts.accountHeader.reconcile')}
      </button>

      {open && (
        <div className="acct-pop" role="dialog">
          {mode === 'ask' ? (
            <>
              <div className="acct-pop-q">
                <Trans
                  k={
                    figure != null
                      ? 'accounts.accountHeader.askTotal'
                      : 'accounts.accountHeader.askBalance'
                  }
                  values={{
                    amount: (
                      // i18n-ignore (CSS classes)
                      <b className={'mask l' + (asked < 0 ? ' neg' : '')}>
                        {fCur(asked, account.currency, { cents: true })} {account.currency}
                      </b>
                    ),
                  }}
                />
              </div>
              {askNote && <div className="acct-pop-note">{askNote}</div>}
              <div className="acct-pop-actions">
                <Button size="sm" variant="ghost" onClick={() => setMode('input')}>
                  {t('accounts.accountHeader.no')}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    onReconcile(account, asked)
                    close()
                  }}
                >
                  {t('accounts.accountHeader.yesMatches')}
                </Button>
              </div>
            </>
          ) : (
            <>
              {inputNote && <div className="acct-pop-note acct-pop-note--lead">{inputNote}</div>}
              <FormField
                label={t(
                  figure != null
                    ? 'accounts.accountHeader.realTotal'
                    : 'accounts.accountHeader.realBalance',
                  { currency: account.currency },
                )}
              >
                <TextField
                  autoFocus
                  value={val}
                  placeholder={
                    figure != null
                      ? String(Math.round(figure * 100) / 100)
                      : t('accounts.accountHeader.actualPlaceholder')
                  }
                  onChange={(e) => setVal(e.target.value)}
                />
              </FormField>
              {has && (
                <div className="acct-pop-diff">
                  <span>{t('accounts.accountHeader.adjustment')}</span>
                  {/* i18n-ignore (CSS classes) */}
                  <b className={diff < 0 ? 'neg mask' : diff > 0 ? 'pos mask' : ''}>
                    {diff === 0
                      ? t('accounts.accountHeader.inSync')
                      : (diff > 0 ? '+' : '') + fCur(diff, account.currency, { cents: true })}
                  </b>
                </div>
              )}
              <div className="acct-pop-actions">
                <Button size="sm" variant="ghost" onClick={() => setMode('ask')}>
                  {t('accounts.accountHeader.back')}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!has}
                  onClick={() => {
                    onReconcile(account, real)
                    close()
                  }}
                >
                  {diff === 0
                    ? t('accounts.accountHeader.confirm')
                    : t('accounts.accountHeader.addAdjustment')}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// ── Prop types ────────────────────────────────────────────────────────────────

export interface AccountHeaderProps {
  account: Account
  dueInfo: DueInfo | null
  stats: AccountStats | null
  menuOpen: boolean
  setMenuOpen: (open: boolean | ((prev: boolean) => boolean)) => void
  collapsed: boolean
  onReopen: () => void
  /** Hover on the reopen button floats the accounts rail (AccountsTab's peek). */
  onReopenHover?: () => void
  onReopenLeave?: () => void
  onAddTxn: () => void
  onEdit: () => void
  onArchive: () => void
  onDelete: () => void
  onManagePayees: () => void
  onManageCategories: () => void
  /** Rename or remove a shared institution (the left rail's bank groups). */
  onManageInstitutions?: () => void
  onImport: () => void
  /** Hands a message to Lucius in a fresh conversation; absent in a context with no chat. */
  onAskLucius?: (text: string) => void
  /** "Review →" on a ready-but-uncommitted statement (B20 async) — opens the import modal
   *  straight at the review step, no re-upload. */
  onReviewStatement?: (statementId: string, filename?: string, uploadedAt?: string) => void
  onExport: () => void
  /** Called with (account, realBalance) — orchestrator wires to hook's reconcile */
  onReconcile: (account: Account, realBalance: number) => void
  /** A Brokerage total account's reconcile: (account, its real total, native currency). */
  onReconcileTotal?: (account: Account, realTotal: number) => void
  /** The user's answer to a connector total held back as suspicious. */
  onConfirmHeldTotal?: (account: Account, accept: boolean) => void
  onReview: () => void
  onStartReview: () => void
}

// ── AccountHeader ─────────────────────────────────────────────────────────────

const LINK_TITLE_KEY: Record<LinkStatus, string> = {
  connected: 'accounts.accountHeader.linkConnected',
  paused: 'accounts.accountHeader.linkPaused',
  disconnected: 'accounts.accountHeader.linkDisconnected',
}

const LINK_STATUS_KEY: Record<LinkStatus, string> = {
  connected: 'accounts.accountHeader.statusConnected',
  paused: 'accounts.accountHeader.statusPaused',
  disconnected: 'accounts.accountHeader.statusDisconnected',
}

export function AccountHeader({
  account,
  dueInfo,
  stats,
  menuOpen,
  setMenuOpen,
  collapsed,
  onReopen,
  onReopenHover,
  onReopenLeave,
  onEdit,
  onArchive,
  onDelete,
  onManagePayees,
  onManageCategories,
  onManageInstitutions,
  onImport,
  onAskLucius,
  onReviewStatement,
  onExport,
  onReconcile,
  onReconcileTotal,
  onConfirmHeldTotal,
  onReview,
  onStartReview,
}: AccountHeaderProps) {
  const t = useT()
  const chatComposer = useChatComposerOptional()
  // The connectors this account is linked to (server-derived label + state), one per connector.
  const linkedProviders = [
    ...new Map((account.externalIds ?? []).map((e) => [e.source, e])).values(),
  ].map((e) => ({ source: e.source, label: e.providerLabel, status: e.status }))
  // Optional: the header also renders outside the router (tests).
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined
  const openConnector = (source: string) => {
    if (router) void router.navigate({ to: '/connectors', search: { connector: source } as never })
    else window.location.assign(`/connectors?connector=${encodeURIComponent(source)}`)
  }
  const openInvestments = () => {
    if (router) void router.navigate({ to: '/investments' as never })
    else window.location.assign('/investments')
  }
  // How the account is valued (ADR 2026-11-10). An unlinked one with no holdings keeps today's
  // Cleared + Uncleared card — its balance IS its total; the value card takes over once it holds
  // something or a connector keeps its total.
  const valuation = account.valuation ?? null
  const valueCard =
    !!valuation && ((valuation.source === 'total' && !!valuation.sync) || account.holdingsBase > 0)
  const totalFooter = valueCard && valuation?.source === 'total'
  // Adding holdings is a conversation (tickers, quantities, a statement to read), so Lucius takes
  // it: the request is pre-filled and the dock opens, but nothing is sent until the user does.
  const askAddHolding = () => {
    chatComposer?.setPendingText(
      account.institution
        ? t('accounts.accountHeader.askAddHoldingAt', {
            name: account.name,
            institution: account.institution,
          })
        : t('accounts.accountHeader.askAddHolding', { name: account.name }),
    )
    window.dispatchEvent(new Event('lx-dock-open'))
  }
  const [viewStatement, setViewStatement] = useState(false)
  const [showStatements, setShowStatements] = useState(false)
  const [linkingBank, setLinkingBank] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const h = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', h)
      document.removeEventListener('keydown', onKey)
    }
  })

  const pending = account.balance - account.clearedBalance

  return (
    <>
      {/* ── header row ─────────────────────────────────────────────────────── */}
      <div className="acct-head">
        <div className="acct-head-l">
          {collapsed && (
            <button
              className="acct-reopen"
              onClick={onReopen}
              onMouseEnter={onReopenHover}
              onMouseLeave={onReopenLeave}
              title={t('accounts.accountHeader.showAccounts')}
            >
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          <div>
            <div className="acct-head-name">
              <div className="acct-head-title" data-ctx-title={account.name}>
                {account.name}
              </div>
              <button
                type="button"
                className="acct-head-edit"
                onClick={onEdit}
                aria-label={t('accounts.accountHeader.editNamed', { name: account.name })}
                title={t('accounts.accountHeader.editAccount')}
              >
                <SquarePen size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="acct-head-sub">
              <span>{typeLabel(account.type)}</span>
              <span className="sep">•</span>
              <span>{account.currency}</span>
              {account.institution && (
                <>
                  <span className="sep">•</span>
                  <span>{account.institution}</span>
                </>
              )}
              {account.lastFour && (
                <>
                  <span className="sep">•</span>
                  <span>•••{account.lastFour}</span>
                </>
              )}
              {linkedProviders.map(({ source, label, status }) => (
                <Fragment key={source}>
                  <span className="sep">•</span>
                  <button
                    type="button"
                    className={
                      status === 'connected'
                        ? 'acct-head-linked'
                        : 'acct-head-linked acct-head-linked--off'
                    }
                    title={t(LINK_TITLE_KEY[status], { label })}
                    onClick={() => openConnector(source)}
                  >
                    <Link2 size={12} aria-hidden="true" />
                    {label}
                    {status !== 'connected' && ` · ${t(LINK_STATUS_KEY[status])}`}
                  </button>
                </Fragment>
              ))}
            </div>
          </div>
        </div>

        <div className="acct-head-actions">
          <Button
            className="acct-head-collapsible"
            size="sm"
            variant="ghost"
            onClick={onManagePayees}
          >
            {t('accounts.accountHeader.managePayees')}
          </Button>
          <Button
            className="acct-head-collapsible"
            size="sm"
            variant="ghost"
            onClick={onManageCategories}
          >
            {t('accounts.accountHeader.manageCategories')}
          </Button>
          <Button className="acct-head-collapsible" size="sm" variant="ghost" onClick={onImport}>
            {t('accounts.accountHeader.import')}
          </Button>
          <div className="acct-menu-wrap" ref={menuRef}>
            <button
              className="btn-ghost-icon"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={t('accounts.accountHeader.moreActions')}
            >
              <MoreHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
            {menuOpen && (
              <div className="acct-menu">
                {/* Folded in from the header row on narrow widths (see accounts.css) */}
                <AccountMenuItem
                  icon="payees"
                  className="acct-menu-collapsible"
                  onClick={() => {
                    setMenuOpen(false)
                    onManagePayees()
                  }}
                >
                  {t('accounts.accountHeader.managePayees')}
                </AccountMenuItem>
                <AccountMenuItem
                  icon="categories"
                  className="acct-menu-collapsible"
                  onClick={() => {
                    setMenuOpen(false)
                    onManageCategories()
                  }}
                >
                  {t('accounts.accountHeader.manageCategories')}
                </AccountMenuItem>
                <AccountMenuItem
                  icon="import"
                  className="acct-menu-collapsible"
                  onClick={() => {
                    setMenuOpen(false)
                    onImport()
                  }}
                >
                  {t('accounts.accountHeader.import')}
                </AccountMenuItem>
                {/* App-wide admin, like the two above — always in the menu, split from this
                    account's own actions below. */}
                {onManageInstitutions && (
                  <AccountMenuItem icon="institutions" onClick={onManageInstitutions}>
                    {t('accounts.accountHeader.manageInstitutions')}
                  </AccountMenuItem>
                )}
                <div className={onManageInstitutions ? 'sep' : 'acct-menu-collapsible sep'} />
                <AccountMenuItem
                  icon="statements"
                  onClick={() => {
                    setMenuOpen(false)
                    setShowStatements(true)
                  }}
                >
                  {t('accounts.accountHeader.statements')}
                </AccountMenuItem>
                <AccountMenuItem icon="export" onClick={onExport}>
                  {t('accounts.accountHeader.exportTransactions')}
                </AccountMenuItem>
                <AccountMenuItem icon="edit" onClick={onEdit}>
                  {t('accounts.accountHeader.editAccount')}
                </AccountMenuItem>
                <AccountMenuItem
                  icon="link"
                  onClick={() => {
                    setMenuOpen(false)
                    setLinkingBank(true)
                  }}
                >
                  {t('accounts.accountHeader.linkBank')}
                </AccountMenuItem>
                <div className="sep" />
                <AccountMenuItem icon="archive" danger onClick={onArchive}>
                  {t('accounts.accountHeader.archiveAccount')}
                </AccountMenuItem>
                <AccountMenuItem icon="delete" danger onClick={onDelete}>
                  {t('accounts.accountHeader.deleteAccount')}
                </AccountMenuItem>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── credit-card due alert ───────────────────────────────────────────── */}
      {/* Honesty tiers: fully PAID congratulates; an ESTIMATE says so (~ + tag) with an
          Import-statement action; statement-backed shows remaining / paid-so-far / minimum.
          Actions (Import statement · Remind me) sit together on the right. */}
      {dueInfo && dueInfo.settled && (
        <div className="acct-alert paid">
          <span className="mark">✓</span>
          <span className="grow">
            {dueInfo.source === 'statement' ? (
              <>
                {dueInfo.totalDue != null ? (
                  <Trans
                    k="accounts.accountHeader.paidInFullTotal"
                    values={{
                      b: (c) => <b>{c}</b>,
                      total: (
                        <span className="mask l">{fCur(dueInfo.totalDue, dueInfo.currency)}</span>
                      ),
                    }}
                  />
                ) : (
                  <Trans k="accounts.accountHeader.paidInFull" values={{ b: (c) => <b>{c}</b> }} />
                )}
                {dueInfo.statementId && (
                  <button
                    type="button"
                    className="acct-alert-src"
                    title={t('accounts.accountHeader.viewTheStatement')}
                    onClick={() => setViewStatement(true)}
                  >
                    {dueInfo.periodStart
                      ? t('accounts.accountHeader.statementPeriod', {
                          start: fDate(dueInfo.periodStart, 'numeric'),
                          end: dueInfo.periodEnd ? fDate(dueInfo.periodEnd, 'numeric') : '…',
                        })
                      : t('accounts.accountHeader.viewStatement')}
                  </button>
                )}
              </>
            ) : (
              // Estimate tier: lead with the REAL fact (the payment received); the folded
              // total is only what it covers — never claim an estimated figure was "paid
              // in full" (the actual payment usually differs).
              <Trans
                k={
                  dueInfo.totalDue != null
                    ? 'accounts.accountHeader.paidCycleOf'
                    : 'accounts.accountHeader.paidCycle'
                }
                values={{
                  paid: <b className="mask l">{fCur(dueInfo.paidAmount ?? 0, dueInfo.currency)}</b>,
                  total:
                    dueInfo.totalDue != null ? (
                      <span className="mask l">~{fCur(dueInfo.totalDue, dueInfo.currency)}</span>
                    ) : (
                      ''
                    ),
                }}
              />
            )}
          </span>
          {dueInfo.source !== 'statement' && (
            <span className="acct-alert-actions">
              <ImportStatementButton
                title={t('accounts.accountHeader.importToConfirmTitle')}
                onClick={onImport}
              />
            </span>
          )}
        </div>
      )}
      {dueInfo && !dueInfo.settled && (
        <div className="acct-alert">
          <span className="mark">●</span>
          <span className="grow">
            {dueInfo.missingForCycle && dueInfo.amountDue <= 0 ? (
              // A newer cycle closed without its statement and the ledger estimate folds
              // to zero — never celebrate an unconfirmed estimate, just ask for the file.
              <>
                {dueInfo.missingCloseDate ? (
                  <Trans
                    k="accounts.accountHeader.missingDated"
                    values={{ date: <b>{fDate(dueInfo.missingCloseDate, 'numeric')}</b> }}
                  />
                ) : (
                  t('accounts.accountHeader.missingLatest')
                )}
              </>
            ) : (
              <>
                {dueInfo.source !== 'statement' && (
                  <b className="acct-alert-est">{t('accounts.accountHeader.estimated')}</b>
                )}
                {dueInfo.partial ? (
                  <>
                    {' '}
                    <Trans
                      k={
                        dueInfo.totalDue != null
                          ? 'accounts.accountHeader.partialOf'
                          : 'accounts.accountHeader.partial'
                      }
                      values={{
                        paid: (
                          <b className="mask l">
                            {fCur(dueInfo.paidAmount ?? 0, dueInfo.currency)}
                          </b>
                        ),
                        total:
                          dueInfo.totalDue != null ? (
                            <span className="mask l">
                              {fCur(dueInfo.totalDue, dueInfo.currency)}
                            </span>
                          ) : (
                            ''
                          ),
                        remaining: (
                          <b className="mask l">{fCur(dueInfo.amountDue, dueInfo.currency)}</b>
                        ),
                      }}
                    />{' '}
                  </>
                ) : (
                  <>
                    {' '}
                    <Trans
                      k="accounts.accountHeader.paymentOf"
                      values={{
                        amount: (
                          <b className="mask l">
                            {dueInfo.source !== 'statement' ? '~' : ''}
                            {fCur(dueInfo.amountDue, dueInfo.currency)}
                          </b>
                        ),
                      }}
                    />{' '}
                  </>
                )}
                {dueInfo.days < 0 ? (
                  <Trans
                    k="accounts.accountHeader.overdueBy"
                    values={{ b: (c) => <b>{c}</b>, count: Math.abs(dueInfo.days) }}
                  />
                ) : (
                  <Trans
                    k="accounts.accountHeader.dueIn"
                    values={{ b: (c) => <b>{c}</b>, count: dueInfo.days }}
                  />
                )}
                {/* the next cycle's close is noise when THIS banner is about a closed-but-unimported cycle */}
                {dueInfo.closeDays != null &&
                  dueInfo.source !== 'statement' &&
                  !dueInfo.missingForCycle && (
                    <>
                      {' '}
                      <Trans
                        k="accounts.accountHeader.closesIn"
                        values={{ b: (c) => <b>{c}</b>, count: dueInfo.closeDays }}
                      />
                    </>
                  )}
                {dueInfo.minPayment != null &&
                  dueInfo.minPayment > 0 &&
                  ((dueInfo.paidAmount ?? 0) < dueInfo.minPayment ? (
                    <>
                      {' '}
                      <Trans
                        k={
                          (dueInfo.paidAmount ?? 0) > 0
                            ? 'accounts.accountHeader.minimumNotMet'
                            : 'accounts.accountHeader.minimum'
                        }
                        values={{
                          amount: (
                            <b className="mask l">{fCur(dueInfo.minPayment, dueInfo.currency)}</b>
                          ),
                        }}
                      />
                    </>
                  ) : (
                    <> {t('accounts.accountHeader.minimumMet')}</>
                  ))}
                .
                {dueInfo.missingForCycle && (
                  <>
                    {' '}
                    {dueInfo.missingCloseDate ? (
                      <Trans
                        k="accounts.accountHeader.missingShortDated"
                        values={{ date: <b>{fDate(dueInfo.missingCloseDate, 'numeric')}</b> }}
                      />
                    ) : (
                      t('accounts.accountHeader.missingShortLatest')
                    )}
                  </>
                )}
                {dueInfo.source === 'statement' && dueInfo.statementId && (
                  <button
                    type="button"
                    className="acct-alert-src"
                    title={t('accounts.accountHeader.printedTitle')}
                    onClick={() => setViewStatement(true)}
                  >
                    {dueInfo.periodStart
                      ? t('accounts.accountHeader.statementPeriod', {
                          start: fDate(dueInfo.periodStart, 'numeric'),
                          end: dueInfo.periodEnd ? fDate(dueInfo.periodEnd, 'numeric') : '…',
                        })
                      : t('accounts.accountHeader.viewStatement')}
                  </button>
                )}
              </>
            )}
          </span>
          <span className="acct-alert-actions">
            {dueInfo.source !== 'statement' && (
              <ImportStatementButton
                title={t('accounts.accountHeader.estimatedTitle')}
                onClick={onImport}
              />
            )}
            {dueInfo.amountDue > 0 && (
              <Button
                size="sm"
                variant="primary"
                className="fi-lucius"
                iconLeft={<Spark size={15} ariaHidden />}
                title={t('accounts.accountHeader.remindTitle')}
                onClick={() => {
                  const due = dueInfo.dueDate
                    ? t('accounts.accountHeader.remindDueBy', { date: dueInfo.dueDate })
                    : dueInfo.days >= 0
                      ? t('accounts.accountHeader.remindDueIn', { count: dueInfo.days })
                      : t('accounts.accountHeader.remindOverdue')
                  const min =
                    dueInfo.minPayment && (dueInfo.paidAmount ?? 0) < dueInfo.minPayment
                      ? t('accounts.accountHeader.remindMinimum', {
                          amount: fCur(dueInfo.minPayment, dueInfo.currency),
                        })
                      : ''
                  const estimate =
                    dueInfo.source !== 'statement'
                      ? t('accounts.accountHeader.remindEstimated')
                      : ''
                  chatComposer?.setPendingText(
                    t('accounts.accountHeader.remindPrompt', {
                      name: account.name,
                      amount: fCur(dueInfo.amountDue, dueInfo.currency),
                      due,
                      min,
                      estimate,
                    }),
                  )
                  window.dispatchEvent(new Event('lx-dock-open'))
                }}
              >
                {t('accounts.accountHeader.remindMe')}
              </Button>
            )}
          </span>
        </div>
      )}

      {viewStatement && dueInfo?.statementId && (
        <StatementViewer
          stmt={{ id: dueInfo.statementId }}
          onClose={() => setViewStatement(false)}
        />
      )}
      {linkingBank && (
        <LinkBankAccountDialog
          account={account}
          onClose={() => setLinkingBank(false)}
          onConnectBank={() => {
            setLinkingBank(false)
            if (router) void router.navigate({ to: '/connectors' as never })
            else window.location.assign('/connectors')
          }}
        />
      )}
      {showStatements && (
        <StatementsModal
          accountId={account.id}
          accountName={account.name}
          onClose={() => setShowStatements(false)}
          onImport={() => {
            setShowStatements(false)
            onImport()
          }}
          onAskLucius={
            onAskLucius &&
            ((text) => {
              setShowStatements(false)
              onAskLucius(text)
            })
          }
          onReviewStatement={
            onReviewStatement &&
            ((statementId, filename, uploadedAt) => {
              setShowStatements(false)
              onReviewStatement(statementId, filename, uploadedAt)
            })
          }
        />
      )}

      {valuation && (
        <AccountValueNotice
          account={account}
          onOpenConnector={() => openConnector(valuation.sourceId)}
          onEdit={onEdit}
          onReviewHoldings={openInvestments}
          onConfirmHeld={(accept) => onConfirmHeldTotal?.(account, accept)}
        />
      )}

      {/* ── balance card ────────────────────────────────────────────────────── */}
      <div className="acct-bal">
        <div className="acct-bal-card">
          {valueCard ? (
            <AccountValueCard account={account} onAddHolding={askAddHolding} onSwitch={onEdit} />
          ) : (
            <>
              <div className="acct-bal-k">
                {account.kind === 'liability'
                  ? t('accounts.accountHeader.balanceOwed')
                  : t('accounts.accountHeader.balance')}
                <BalanceTermsInfo
                  total={t('accounts.accountHeader.workingBalance')}
                  meaning={t('accounts.accountHeader.workingMeaning')}
                />
              </div>
              <div className="acct-bal-breakdown">
                <div className="acct-bal-part">
                  <div className={'acct-bal-fig mask' + (account.clearedBalance > 0 ? ' pos' : '')}>
                    {fCur(account.clearedBalance, account.currency, { cents: true })}
                  </div>
                  <div className="acct-bal-lbl">{t('accounts.accountHeader.cleared')}</div>
                </div>
                <div className="acct-bal-grp">
                  <span className="acct-bal-op">+</span>
                  <div className="acct-bal-part">
                    <div className={'acct-bal-fig mask' + (pending > 0 ? ' pos' : '')}>
                      {fCur(pending, account.currency, { cents: true })}
                    </div>
                    <div className="acct-bal-lbl">{t('accounts.accountHeader.uncleared')}</div>
                  </div>
                </div>
                <div className="acct-bal-grp">
                  <span className="acct-bal-op">=</span>
                  <div className="acct-bal-part">
                    <div className={'acct-bal-fig work mask' + (account.balance > 0 ? ' pos' : '')}>
                      {fCur(account.balance, account.currency, { cents: true })}
                    </div>
                    <div className="acct-bal-lbl">{t('accounts.accountHeader.workingBalance')}</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* reconcile line + stats */}
          <div className="acct-recon-line">
            {totalFooter && valuation && (
              <span className="acct-recon-group">
                <AccountValueFooter account={account} />
                {!isWaiting(valuation) && valuation.totalNative != null && (
                  <ReconcilePopover
                    account={account}
                    figure={valuation.totalNative}
                    askNote={
                      valuation.sync && valuation.linkStatus === 'connected'
                        ? t('accounts.accountHeader.latestTotal', {
                            name: account.institution || t('accounts.accountHeader.yourBrokerage'),
                          })
                        : undefined
                    }
                    inputNote={
                      valuation.sync && valuation.linkStatus === 'connected'
                        ? t('accounts.accountHeader.replacedAt', {
                            name:
                              account.institution || t('accounts.accountHeader.yourBrokerageLower'),
                          })
                        : undefined
                    }
                    onReconcile={(a, total) => onReconcileTotal?.(a, total)}
                  />
                )}
              </span>
            )}
            {!totalFooter && (
              <span className="acct-recon-group">
                <span className="acct-recon-stat">
                  {account.lastReconciled && isReconcileOverdue(account.lastReconciled) ? (
                    <span
                      className="acct-recon-stat"
                      title={t('accounts.accountHeader.overdueTitle')}
                    >
                      <ClockAlert size={14} className="warn" aria-hidden="true" />
                      {t('accounts.accountHeader.reconciledOn', {
                        date: fDate(account.lastReconciled, 'numeric', 'auto'),
                      })}{' '}
                      <span className="warn">
                        {t('accounts.accountHeader.daysAgo', {
                          count: daysSinceReconcile(account.lastReconciled),
                        })}
                      </span>
                    </span>
                  ) : account.lastReconciled ? (
                    <>
                      <CircleCheck size={14} className="ok" aria-hidden="true" />
                      {t('accounts.accountHeader.reconciledOn', {
                        date: fDate(account.lastReconciled, 'numeric', 'auto'),
                      })}
                    </>
                  ) : (
                    <>
                      <ClockAlert size={14} className="warn" aria-hidden="true" />
                      {t('accounts.accountHeader.neverReconciled')}
                    </>
                  )}
                </span>
                <ReconcilePopover account={account} onReconcile={onReconcile} />
              </span>
            )}
            {/* Gated on `stats` existing, never on count, so the line doesn't disappear at 0 txns. */}
            {stats && (
              <>
                <span className="acct-recon-grow" />
                <span className="acct-recon-group acct-recon-group--review">
                  <ReviewStrip
                    count={stats.review}
                    onReview={onReview}
                    onStartReview={onStartReview}
                  />
                  <TxnCount count={stats.count} />
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────
